"""Habit workflow v2. Persistent preferences and mission records live outside checkpoints."""

import hashlib
from datetime import UTC, date, datetime, time, timedelta
from typing import TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from langgraph.types import interrupt
from pydantic import AwareDatetime, TypeAdapter, ValidationError

from .graph import Context, allocate
from .habit_agents import (
    Mission,
    SlotChoice,
    advise,
    first_action,
    history_tool,
    slots_tool,
    suggest_habits,
)
from .models import Decision, GoalRequest, HabitEntry, Insight, PracticeAction, Task, Window
from .store import Conflict, encode


class HabitState(TypedDict, total=False):
    request: dict
    route: str
    day: str
    habit: dict
    mission: dict
    practice: dict
    repeat_of: str | None
    exact_start: str | None
    draft: dict
    version: int
    rounds: int
    limit: int
    issue: str
    result: dict


def finish(status, **detail):
    return {"route": "end", "result": {"status": status, **detail}}


def ask(kind, actions, **payload):
    answer = Decision.model_validate(interrupt({"kind": kind, "actions": actions, **payload}))
    if answer.action not in actions:
        raise Conflict("INVALID_DECISION")
    return answer


def selected_start(raw, day):
    if raw is None:
        return None
    if not isinstance(raw, str):
        raise ValueError("Expected a local timestamp with offset")
    start = TypeAdapter(AwareDatetime).validate_python(raw)
    if start.date().isoformat() != day:
        raise ValueError("Start must be on the practice day")
    return start.isoformat()


def apply_conditions(request, patch):
    allowed = {
        "profile",
        "windows",
        "calendar_known",
        "tasks",
        "goals",
        "mode",
        "energy",
        "focus_task_id",
    }
    try:
        return GoalRequest.model_validate(
            {**request, **{k: v for k, v in patch.items() if k in allowed}}
        ).model_dump(mode="json")
    except ValidationError as exc:
        raise Conflict("INVALID_CONDITIONS") from exc


def safety(state, runtime: Runtime[Context]):
    ctx = runtime.context
    if ctx.store.supported(ctx.user) or ctx.safety_check(state["request"]):
        if not ctx.store.supported(ctx.user):
            ctx.store.enter_support(ctx.user)
        return finish("SUPPORT")
    return {"route": "stage"}


def stage(state, runtime: Runtime[Context]):
    ctx = runtime.context
    r = state["request"]
    day = r.get("local_day") or (
        r["windows"][0]["start"][:10] if r["windows"] else datetime.now(UTC).date().isoformat()
    )
    habit = ctx.store.habit(ctx.user)
    if r["intent"] == "HABIT_CHAT":
        return {"route": "review", "habit": habit or {}, "day": day}
    if r["intent"] == "HABIT_REVIEW" and not habit:
        return finish("DEFERRED", reason="HABIT_REQUIRED")
    if r["intent"] == "HABIT_REVIEW" and habit:
        return {"route": "review", "habit": habit, "day": day}
    existing = ctx.store.daily_plan(ctx.user, day)
    if existing and r.get("habit_entry"):
        return finish("EXISTING_MISSION", plan=existing)
    if existing and r["intent"] != "HABIT_SETUP":
        return finish("CONFIRMED", plan=existing)
    if r.get("habit_entry") and (not habit or r["intent"] == "HABIT_SETUP"):
        return {"route": "setup", "day": day, "habit": habit or {}}
    if habit and habit.get("practice") and r["intent"] == "HABIT":
        return {"route": "mission", "day": day, "habit": habit}
    return {"route": "context", "day": day, "habit": habit or {}}


def schedule_context(state, runtime: Runtime[Context]):
    r = state["request"]
    issue = state.get("issue")
    if not issue:
        if not r["calendar_known"] or not r["windows"]:
            issue = "AVAILABILITY_REQUIRED"
        elif not state["habit"] and not r["profile"]["values"]:
            issue = "PROFILE_REQUIRED"
    if issue:
        if state["rounds"] >= runtime.context.max_rounds:
            return finish("DEFERRED", reason=issue)
        actions = ["update", "rest", "defer"]
        if issue == "INSUFFICIENT_TIME" and state["mission"]["minutes"] > 1:
            actions.append("shrink")
        d = ask(
            "conditions",
            actions,
            reason=issue,
            guidance="사용할 수 있는 시간이나 가치를 알려 주세요. 오늘은 쉬어도 괜찮아요.",
        )
        if d.action == "shrink":
            return smaller(state)
        if d.action != "update":
            return finish("RESTING" if d.action == "rest" else "DEFERRED")
        request = apply_conditions(r, d.changes)
        route = (
            "schedule"
            if issue == "INSUFFICIENT_TIME" and request["windows"] and request["calendar_known"]
            else "context"
        )
        return {
            "request": request,
            "rounds": state["rounds"] + 1,
            "issue": "",
            "route": route,
            "exact_start": None if "windows" in d.changes else state.get("exact_start"),
        }
    setup = not state["habit"] or r["intent"] == "HABIT_SETUP"
    return {"route": "setup" if setup else "mission"}


async def setup(state, runtime: Runtime[Context]):
    ctx, r = runtime.context, state["request"]
    if entry := r.get("habit_entry"):
        proposal, facts = await first_action(ctx, entry, r["profile"], r["tasks"])
        d = ask(
            "first_action",
            ["select", "revise", "defer"],
            proposal=proposal.model_dump(),
            scene=entry["scene"],
            scene_facts=facts.model_dump(),
            guidance="이어갈 목표와 한 번 해볼 행동을 확인해 주세요.",
        )
        if d.action == "defer":
            return finish("DEFERRED")
        try:
            if d.action == "revise":
                updated = HabitEntry.model_validate({**entry, **d.changes})
                return {
                    "request": {**r, "habit_entry": updated.model_dump(mode="json")},
                    "route": "setup",
                }
            changes = dict(d.changes)
            start = selected_start(changes.pop("start_at", entry.get("start_at")), state["day"])
            if start:
                changes["cue"] = ""
            practice = PracticeAction.model_validate({**proposal.model_dump(), **changes})
        except ValueError as exc:
            raise Conflict("INVALID_CONDITIONS") from exc
        habit = {
            "id": hashlib.sha256(encode([ctx.thread, "practice"]).encode()).hexdigest()[:24],
            "title": practice.goal,
            "minutes": practice.minutes,
            "practice": practice.model_dump(),
            "profile": {**r["profile"], "values": [entry["value"]], "area": entry["area"]},
        }
        if existing := ctx.store.daily_plan(ctx.user, state["day"]):
            return finish("EXISTING_MISSION", plan=existing)
        if not ctx.store.save_habit(ctx.user, habit, state["habit"].get("id")):
            return finish("DEFERRED", reason="HABIT_CHANGED")
        return {
            "habit": habit,
            "practice": practice.model_dump(),
            "exact_start": start,
            "route": "mission",
        }
    profile = r["profile"]
    if not profile["values"] and state["habit"]:
        profile = state["habit"]["profile"]
    options = await suggest_habits(ctx, profile, r["goals"])
    d = ask(
        "topic_choice",
        ["select", "defer"],
        topics=options.model_dump()["items"],
        guidance="일상에서 반복해 보고 싶은 행동을 하나 골라 주세요.",
    )
    if d.action == "defer":
        return finish("DEFERRED")
    choice = next((x for x in options.items if x.id == d.topic_id), None)
    if choice is None:
        raise Conflict("UNKNOWN_TOPIC")
    habit = {
        "id": hashlib.sha256(encode([ctx.thread, choice.id]).encode()).hexdigest()[:24],
        "title": choice.title,
        "minutes": choice.minutes,
        "profile": profile,
    }
    if not ctx.store.save_habit(ctx.user, habit, state["habit"].get("id")):
        return finish("DEFERRED", reason="HABIT_CHANGED")
    existing = ctx.store.daily_plan(ctx.user, state["day"])
    if existing:
        return finish("CONFIRMED", plan=existing, habit=habit)
    return {"habit": habit, "route": "mission"}


async def mission(state, runtime: Runtime[Context]):
    ctx, r, h = runtime.context, state["request"], state["habit"]
    focus = next((t for t in r["tasks"] if t["id"] == r.get("focus_task_id")), None)
    if focus and (
        ctx.store.done(ctx.user, focus)
        or any(
            not ctx.store.done(ctx.user, t) for t in r["tasks"] if t["id"] in focus["depends_on"]
        )
    ):
        return finish("DEFERRED", reason="TASK_UNAVAILABLE")
    practice = state.get("practice") or h.get("practice")
    if practice and not focus:
        minutes = min(practice["minutes"], state.get("limit", 60))
        if r.get("energy") == "low":
            minutes = min(minutes, 5)
        return {
            "mission": {
                "title": practice["action"],
                "minutes": minutes,
                "cue": practice["cue"],
                "rationale": practice["goal"],
            },
            "issue": "",
            "route": "schedule",
        }
    title = focus["title"] if focus else h["title"]
    limit = min(state.get("limit", 60), focus["minutes"] if focus else h["minutes"])
    if r.get("energy") == "low" or state["rounds"] >= ctx.max_rounds:
        limit = min(limit, 5)
    reader = history_tool(ctx, h["id"])
    history = [] if focus else ctx.store.habit_history(ctx.user, h["id"])
    rationale = f"직접 선택한 {'과업' if focus else '습관'}을 오늘 가능한 크기로 제안했어요."
    if history and history[0].get("after", {}).get("pleasure"):
        rationale = f"최근 실천 후 즐거움을 {history[0]['after']['pleasure']}점으로 기록했어요."
    default = Mission(title=title, minutes=limit, rationale=rationale)
    suggestion = await advise(
        ctx,
        "habit",
        {
            "task": "오늘 실천할 행동 한 가지",
            "habit": title,
            "value": h["profile"]["values"],
            "limit_minutes": limit,
            "energy": r.get("energy"),
            "has_history": bool(history),
        },
        Mission,
        default,
        reader if history else None,
    )
    return {
        "mission": {**suggestion.model_dump(), "minutes": min(suggestion.minutes, limit)},
        "issue": "",
        "route": "schedule",
    }


def candidate_slots(r, day, task, busy):
    proposal = {
        "steps": [
            {
                "id": "today",
                "task_id": task["id"],
                "title": task["title"],
                "minutes": task["minutes"],
            }
        ]
    }
    slots = []
    for raw in r["windows"]:
        window = Window.model_validate(raw)
        midnight = datetime.combine(date.fromisoformat(day), time.min, window.start.tzinfo)
        start, end = max(window.start, midnight), min(window.end, midnight + timedelta(days=1))
        while start < end and len(slots) < 4:
            request = {
                **r,
                "tasks": [task],
                "focus_task_id": None,
                "windows": [{"start": start, "end": end}],
            }
            try:
                step = allocate(request, proposal, busy)[0]
            except Conflict as exc:
                if str(exc) != "INSUFFICIENT_TIME":
                    raise
                break
            slots.append(step)
            start = datetime.fromisoformat(step["end"])
    return slots


async def schedule(state, runtime: Runtime[Context]):
    ctx, r, h, m = runtime.context, state["request"], state["habit"], state["mission"]
    if state["rounds"] >= ctx.max_rounds and m["minutes"] > 5:
        return {"route": "mission", "limit": 5}
    chosen = next((t for t in r["tasks"] if t["id"] == r.get("focus_task_id")), {})
    task = Task(
        id="mission-" + h["id"],
        occurrence=state["day"],
        title=m["title"],
        minutes=m["minutes"],
        deadline=chosen.get("deadline"),
    ).model_dump(mode="json")
    if state.get("exact_start"):
        start = datetime.fromisoformat(state["exact_start"])
        end = start + timedelta(minutes=m["minutes"])
        windows = [Window.model_validate(window) for window in r["windows"]]
        if windows and not any(window.start <= start and end <= window.end for window in windows):
            return {"route": "context", "issue": "INSUFFICIENT_TIME"}
        r = {
            **r,
            "calendar_known": True,
            "windows": [
                {
                    "start": start.isoformat(),
                    "end": end.isoformat(),
                }
            ],
        }
    if "cue" in m and not (r["calendar_known"] and r["windows"]):
        step = {
            "id": "today",
            "task_id": task["id"],
            "title": task["title"],
            "minutes": task["minutes"],
            "points": 80,
            "start": None,
            "end": None,
        }
        return save_draft(ctx, state, task, step, ctx.store.revision(ctx.user))
    revision, busy = ctx.store.calendar_snapshot(ctx.user)
    slots = candidate_slots(r, state["day"], task, busy)
    if not slots:
        if state["rounds"] >= ctx.max_rounds:
            return finish("DEFERRED", reason="INSUFFICIENT_TIME")
        return {"route": "context", "issue": "INSUFFICIENT_TIME"}
    available = [{"index": i, "start": s["start"], "end": s["end"]} for i, s in enumerate(slots)]
    selection = await advise(
        ctx,
        "schedule",
        {
            "task": "허용 시간 중 하나를 선택",
            "minutes": m["minutes"],
            "count": len(slots),
            "revision": revision,
            "windows": r["windows"],
        },
        SlotChoice,
        SlotChoice(index=0, guidance="선택한 시간 안에 배치했어요."),
        slots_tool(available),
    )
    selected = slots[selection.index] if selection.index < len(slots) else slots[0]
    return save_draft(ctx, state, task, selected, revision)


def save_draft(ctx, state, task, selected, revision):
    r, h, m = state["request"], state["habit"], state["mission"]
    version = state["version"] + 1
    draft = ctx.store.draft(
        ctx.user,
        ctx.thread,
        version,
        {
            "steps": [selected],
            "tasks": [task],
            "replaces_plan_id": None,
            "habit_id": h["id"],
            "mission_day": state["day"],
            "value_practice": bool(h.get("profile", {}).get("values"))
            and not r.get("focus_task_id"),
            "repeat_of": state.get("repeat_of"),
            "focus_task_id": r.get("focus_task_id"),
            "calendar_revision": revision,
            "rationale": m["rationale"],
            "cue": m.get("cue"),
        },
    )
    return {"draft": draft, "version": version, "route": "confirm"}


def smaller(state):
    return {
        "limit": max(1, min(5, state["mission"]["minutes"] // 2)),
        "rounds": state["rounds"] + 1,
        "route": "mission",
    }


def confirm(state, runtime: Runtime[Context]):
    draft = state["draft"]
    actions = ["approve", "rest", "cancel"]
    if state["rounds"] < runtime.context.max_rounds:
        actions.append("reschedule")
        if state["mission"]["minutes"] > 1:
            actions.append("shrink")
    d = ask("plan_approval", actions, draft=draft, guidance=draft["rationale"])
    if (d.draft_id, d.version) != (draft["id"], draft["version"]):
        raise Conflict("STALE_PLAN")
    if d.action == "approve":
        return {"route": "commit"}
    if d.action == "shrink":
        return smaller(state)
    if d.action == "reschedule":
        if not d.changes.get("windows"):
            raise Conflict("AVAILABILITY_REQUIRED")
        return {
            "request": apply_conditions(
                state["request"], {"windows": d.changes["windows"], "calendar_known": True}
            ),
            "rounds": state["rounds"] + 1,
            "route": "schedule",
            "exact_start": None,
        }
    return finish("RESTING" if d.action == "rest" else "CANCELLED")


def commit(state, runtime: Runtime[Context]):
    ctx = runtime.context
    try:
        plan = ctx.store.commit(ctx.user, ctx.thread, state["draft"])
    except Conflict as exc:
        if str(exc) == "MISSION_ALREADY_CONFIRMED":
            return finish("EXISTING_MISSION", plan=ctx.store.daily_plan(ctx.user, state["day"]))
        if str(exc) == "HABIT_CHANGED":
            return finish("DEFERRED", reason="HABIT_CHANGED")
        if str(exc) != "CALENDAR_CHANGED":
            raise
        if state["rounds"] >= ctx.max_rounds:
            return finish("DEFERRED", reason="CALENDAR_CHANGED")
        return {"route": "schedule", "rounds": state["rounds"] + 1}
    return finish("CONFIRMED", plan=plan)


async def review(state, runtime: Runtime[Context]):
    ctx, r, h = runtime.context, state["request"], state["habit"]
    if r["intent"] == "HABIT_CHAT":
        reply = await advise(
            ctx,
            "habit",
            {"task": "습관에 대한 짧은 질문", "habit": h.get("title"), "message": r["message"]},
            Insight,
            Insight(summary="오늘 해볼 행동이나 실천하면서 어려웠던 점을 알려 주세요."),
            history_tool(ctx, h["id"]) if h else None,
        )
        return finish("REPLIED", reply=reply.summary)
    result = await advise(
        ctx,
        "habit",
        {"task": "회고에 답하고 다음 선택 안내", "habit": h["title"], "experience": r["message"]},
        Insight,
        Insight(summary="오늘의 경험을 남기거나 다음 행동을 조정해 볼까요?"),
        history_tool(ctx, h["id"]),
    )
    d = ask(
        "review", ["record", "rest", "replan"], review=result.model_dump(), guidance=result.summary
    )
    if d.action == "replan" and "next_day" in d.changes:
        try:
            day = date.fromisoformat(d.changes["next_day"])
            if day <= date.fromisoformat(state["day"]):
                raise ValueError("Choose a later practice day")
            source = ctx.store.daily_plan(ctx.user, state["day"])
            if not source or source.get("habit_id") != h["id"]:
                raise ValueError("Select a practice for this habit")
            previous = source["steps"][0]
            start = selected_start(d.changes.get("start_at"), day.isoformat())
            practice = PracticeAction.model_validate(
                {
                    "goal": h["title"],
                    "action": d.changes.get("action", previous["title"]),
                    "minutes": d.changes.get("minutes", previous["minutes"]),
                    "cue": "" if start else d.changes.get("cue", source.get("cue") or ""),
                }
            )
        except (TypeError, ValueError) as exc:
            raise Conflict("INVALID_CONDITIONS") from exc
        ctx.store.record_review(
            ctx.user,
            ctx.thread,
            r["message"],
            result.model_dump(),
            d.action,
            habit=h["id"],
            day=state["day"],
        )
        if existing := ctx.store.daily_plan(ctx.user, day.isoformat()):
            return finish("CONFIRMED", plan=existing)
        return {
            "route": "mission",
            "day": day.isoformat(),
            "repeat_of": source["id"]
            if (practice.action == previous["title"] or d.changes.get("smaller") is True)
            else None,
            "exact_start": start,
            "practice": practice.model_dump(),
            "request": {
                **r,
                "local_day": day.isoformat(),
                "calendar_known": False,
                "windows": [],
                "focus_task_id": None,
            },
        }
    ctx.store.record_review(
        ctx.user,
        ctx.thread,
        r["message"],
        result.model_dump(),
        d.action,
        habit=h["id"],
        day=state["day"],
    )
    if d.action == "replan":
        updated = apply_conditions(r, d.changes)
        day = updated["windows"][0]["start"][:10] if updated["windows"] else state["day"]
        existing = ctx.store.daily_plan(ctx.user, day)
        if existing:
            return finish("CONFIRMED", plan=existing)
        return {"route": "context", "request": updated, "day": day}
    return finish("RESTING" if d.action == "rest" else "REVIEWED", review=result.model_dump())


def build_habit_graph(checkpointer):
    graph = StateGraph(HabitState, context_schema=Context)
    nodes = {
        "safe": ("SafetyGuardNode", safety),
        "stage": ("StageRouterNode", stage),
        "context": ("ScheduleContextNode", schedule_context),
        "setup": ("HabitSetupNode", setup),
        "mission": ("DailyMissionNode", mission),
        "schedule": ("ScheduleProposalNode", schedule),
        "confirm": ("UserConfirmationNode", confirm),
        "commit": ("PlanCommitNode", commit),
        "review": ("ReviewAndAdjustNode", review),
    }
    routes = {
        "safe": ["stage", "end"],
        "stage": ["context", "setup", "mission", "review", "end"],
        "context": ["context", "setup", "mission", "schedule", "end"],
        "setup": ["setup", "mission", "end"],
        "mission": ["schedule", "end"],
        "schedule": ["mission", "context", "confirm", "end"],
        "confirm": ["commit", "schedule", "mission", "end"],
        "commit": ["end", "schedule"],
        "review": ["context", "mission", "end"],
    }
    for name, fn in nodes.values():
        graph.add_node(name, fn)
    graph.add_edge(START, nodes["safe"][0])
    for key, choices in routes.items():
        graph.add_conditional_edges(
            nodes[key][0],
            lambda state: state["route"],
            {k: END if k == "end" else nodes[k][0] for k in choices},
        )
    return graph.compile(checkpointer=checkpointer)
