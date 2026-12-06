"""Main Workflow. Persistent preferences and mission records live outside checkpoints."""

import hashlib
from datetime import UTC, date, datetime, time, timedelta
from typing import TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from langgraph.types import interrupt
from pydantic import AwareDatetime, TypeAdapter, ValidationError

from app.core.errors import Conflict
from app.core.helpers import encode
from app.domains.planning.schemas import Task, Window
from app.domains.workflow.schemas import Decision, GoalRequest, HabitEntry, PracticeAction

from .agents import (
    Mission,
    SlotChoice,
    advise,
    barrier_review,
    first_action,
    history_tool,
    slots_tool,
    suggest_habits,
)
from .allocation import allocate, task_order
from .context import Context
from .detail_graph import build_detail_graph, detail_guidance
from .schemas import Insight


class HabitState(TypedDict, total=False):
    request: dict
    route: str
    day: str
    habit: dict
    mission: dict
    practice: dict
    repeat_of: str | None
    replaces: str | None
    talk: list[dict]
    first_only: bool
    step_edit: dict | None
    detail_origin: dict
    detail_result: dict
    exact_start: str | None
    draft: dict
    version: int
    rounds: int
    limit: int
    issue: str
    result: dict


# A missed-practice review hears at most this many messages before the person decides.
REVIEW_TURNS = 3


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
    if ctx.records.supported(ctx.user) or ctx.safety_check(state["request"]):
        if not ctx.records.supported(ctx.user):
            ctx.records.enter_support(ctx.user)
        return finish("SUPPORT")
    return {"route": "readiness"}


def readiness(state, runtime: Runtime[Context]):
    ctx, request = runtime.context, state["request"]
    profile = request["profile"]
    if not profile["values"] and not ctx.records.habit(ctx.user):
        d = ask(
            "conditions",
            ["update", "defer"],
            reason="PROFILE_REQUIRED",
            guidance="생활 리듬과 지금 챙기고 싶은 가치를 알려 주세요.",
        )
        if d.action == "defer":
            return finish("DEFERRED")
        return {"route": "readiness", "request": apply_conditions(request, d.changes)}
    status = ctx.records.readiness_status(ctx.user)
    if status == "concern":
        ctx.records.enter_support(ctx.user)
        return finish("SUPPORT")
    if status in {"ready", "ready_light"}:
        if status == "ready_light":
            return {"route": "stage", "request": {**request, "energy": "low"}}
        return {"route": "stage"}
    if status == "missing":
        d = ask(
            "conditions",
            ["update", "defer", "support"],
            reason="SCREENING_REQUIRED",
            guidance="상태 확인 화면에서 최근 2주간의 우울 증상에 답한 뒤 이어가세요.",
        )
        if d.action == "update":
            return {"route": "readiness"}
    else:
        guidance = "현재 본인의 안전이 걱정되나요?"
        if status == "high":
            guidance = (
                "전문가와 상담을 권해요. 지금 안전하고 원한다면 작은 행동 하나로 시작할 수 있어요."
            )
        d = ask(
            "conditions",
            ["update", "continue_safe", "rest", "support", "urgent_help"],
            reason="CARE_OFFER" if status == "high" else "CURRENT_SAFETY",
            guidance=guidance,
        )
        if d.action == "update":
            return {"route": "readiness"}
        if d.action == "continue_safe":
            if not ctx.records.confirm_readiness(ctx.user, status):
                return {"route": "readiness"}
            if status == "high":
                return {
                    "request": {
                        **request,
                        "energy": "low",
                        "intent": "HABIT_CHECK" if request["intent"] == "HABIT_CHECK" else "HABIT",
                    },
                    "route": "stage",
                }
            return {"route": "stage"}
    if d.action in {"support", "urgent_help"}:
        ctx.records.enter_support(ctx.user)
        return finish("SUPPORT")
    return finish("RESTING" if d.action == "rest" else "DEFERRED")


def stage(state, runtime: Runtime[Context]):
    ctx = runtime.context
    r = state["request"]
    day = r.get("local_day") or (
        r["windows"][0]["start"][:10] if r["windows"] else datetime.now(UTC).date().isoformat()
    )
    habit = ctx.records.habit(ctx.user)
    if r["intent"] == "HABIT_CHECK":
        return finish("READY")
    if r["intent"] in {"CHAT", "HABIT_CHAT"}:
        return {"route": "review", "habit": habit or {}, "day": day}
    if r["intent"] in {"REVIEW", "HABIT_REVIEW"} and not habit:
        return finish("DEFERRED", reason="HABIT_REQUIRED")
    if r["intent"] in {"REVIEW", "HABIT_REVIEW"} and habit:
        return {"route": "review", "habit": habit, "day": day}
    if r["intent"] == "PLAN":
        return {"route": "detail_input", "day": day, "habit": habit or {}}
    existing = ctx.records.daily_plan(ctx.user, day)
    if existing and r.get("habit_entry"):
        return finish("EXISTING_MISSION", plan=existing)
    if existing and r["intent"] != "HABIT_SETUP":
        return finish("CONFIRMED", plan=existing)
    if r.get("habit_entry") and (not habit or r["intent"] == "HABIT_SETUP"):
        return {"route": "setup", "day": day, "habit": habit or {}}
    if habit and habit.get("practice") and r["intent"] == "HABIT":
        return {"route": "mission", "day": day, "habit": habit}
    return {"route": "context", "day": day, "habit": habit or {}}


async def schedule_context(state, runtime: Runtime[Context]):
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
            return await smaller(state, runtime.context)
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
        if existing := ctx.records.daily_plan(ctx.user, state["day"]):
            return finish("EXISTING_MISSION", plan=existing)
        if not ctx.records.save_habit(ctx.user, habit, state["habit"].get("id")):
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
    if not ctx.records.save_habit(ctx.user, habit, state["habit"].get("id")):
        return finish("DEFERRED", reason="HABIT_CHANGED")
    existing = ctx.records.daily_plan(ctx.user, state["day"])
    if existing:
        return finish("CONFIRMED", plan=existing, habit=habit)
    return {"habit": habit, "route": "mission"}


async def mission(state, runtime: Runtime[Context]):
    ctx, r, h = runtime.context, state["request"], state["habit"]
    focus = next((t for t in r["tasks"] if t["id"] == r.get("focus_task_id")), None)
    if focus and (
        ctx.records.done(ctx.user, focus)
        or any(
            not ctx.records.done(ctx.user, t) for t in r["tasks"] if t["id"] in focus["depends_on"]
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
    history = [] if focus else ctx.records.habit_history(ctx.user, h["id"])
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
        return save_draft(ctx, state, task, step, ctx.records.revision(ctx.user))
    revision, busy = ctx.records.calendar_snapshot(ctx.user)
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
    draft = ctx.records.draft(
        ctx.user,
        ctx.thread,
        version,
        {
            "steps": [selected],
            "tasks": [task],
            "replaces_plan_id": state.get("replaces"),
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


async def detail_input(state, runtime: Runtime[Context]):
    ctx, r = runtime.context, state["request"]
    if state["rounds"] >= ctx.max_rounds and state.get("issue"):
        return finish("DEFERRED", reason="REVISION_LIMIT")
    if not r["profile"]["values"]:
        values = state.get("habit", {}).get("profile", {}).get("values", [])
        r = {**r, "profile": {**r["profile"], "values": values}}
    issue = state.get("issue")
    if not issue and not r["profile"]["values"]:
        issue = "PROFILE_REQUIRED"
    if not issue and (not r["calendar_known"] or not r["windows"]):
        issue = "AVAILABILITY_REQUIRED"
    if issue:
        actions = ["update", "rest", "defer", "first_step"]
        if (
            issue == "INSUFFICIENT_TIME"
            and r["tasks"]
            and not state.get("first_only")
            and r.get("energy") != "low"
        ):
            actions.append("minimum")
        d = ask(
            "conditions",
            actions,
            reason=issue,
            guidance=detail_guidance(issue),
        )
        if d.action == "minimum":
            return {
                "route": "detail_input",
                "issue": "",
                "step_edit": None,
                "first_only": True,
                "rounds": state["rounds"] + 1,
            }
        if d.action == "first_step":
            return {"request": {**r, "intent": "HABIT"}, "route": "stage", "issue": ""}
        if d.action != "update":
            return finish("RESTING" if d.action == "rest" else "DEFERRED")
        return {
            "request": apply_conditions(r, d.changes),
            "step_edit": None,
            "issue": "",
            "rounds": state["rounds"] + 1,
            "route": "detail_input",
        }
    done = {t["id"] for t in r["tasks"] if ctx.records.done(ctx.user, t)}
    tasks = [
        {**t, "depends_on": [d for d in t["depends_on"] if d not in done]}
        for t in r["tasks"]
        if t["id"] not in done
    ]
    if not tasks:
        options = await suggest_habits(ctx, r["profile"], r["goals"])
        d = ask("topic_choice", ["select", "defer"], topics=options.model_dump()["items"])
        if d.action == "defer":
            return finish("DEFERRED")
        choice = next((t for t in options.items if t.id == d.topic_id), None)
        if choice is None:
            raise Conflict("UNKNOWN_TOPIC")
        tasks = [
            Task(
                id="topic-" + ctx.thread[:16], title=choice.title, minutes=choice.minutes
            ).model_dump(mode="json")
        ]
    focus = r.get("focus_task_id")
    if focus not in {t["id"] for t in tasks}:
        focus = None
    return {"request": {**r, "tasks": tasks, "focus_task_id": focus}, "route": "detail"}


def detail_draft(state, runtime: Runtime[Context]):
    ctx, r, outcome = runtime.context, state["request"], state["detail_result"]
    if "issue" in outcome:
        return {"issue": outcome["issue"], "route": "detail_input"}
    origin = state.get("detail_origin", {})
    practice = {}
    if origin.get("tasks") == r["tasks"]:
        practice = {
            k: origin[k]
            for k in ("habit_id", "mission_day", "value_practice", "repeat_of")
            if k in origin
        }
    version = state["version"] + 1
    draft = ctx.records.draft(
        ctx.user,
        ctx.thread,
        version,
        {
            **practice,
            "steps": outcome["steps"],
            "scope": outcome.get("scope"),
            "calendar_revision": outcome["calendar_revision"],
            "tasks": r["tasks"],
            "replaces_plan_id": r.get("replaces_plan_id"),
            "rationale": outcome["guidance"],
        },
    )
    return {"draft": draft, "version": version, "route": "confirm"}


async def smaller(state, ctx):
    m = state["mission"]
    minutes = max(1, min(5, m["minutes"] // 2))
    action = m["title"]
    if "읽" in action:
        first = "읽을 자료를 열고 첫 문장 읽기"
    elif "걷" in action or "산책" in action:
        first = "걸을 때 신을 신발 꺼내기"
    else:
        first = f"‘{state['habit']['title'][:75]}’의 첫 동작 한 가지 적기"
    if first == action:
        first = "시작할 때 쓸 물건 하나 곁에 두기"
    fallback = Mission(
        title=first, minutes=minutes, rationale="오늘의 행동을 시작할 첫 동작으로 줄였어요."
    )
    reduced = await advise(
        ctx,
        "habit",
        {
            "task": "목표를 유지하고 행동을 시작할 첫 동작 한 가지만 제안",
            "action": action,
            "value": state["habit"]["profile"]["values"],
            "limit_minutes": minutes,
        },
        Mission,
        fallback,
    )
    if reduced.title == action:
        reduced = fallback
    return {
        "mission": {**m, **reduced.model_dump(), "minutes": min(minutes, reduced.minutes)},
        "rounds": state["rounds"] + 1,
        "route": "schedule",
    }


async def confirm(state, runtime: Runtime[Context]):
    draft = state["draft"]
    actions = ["approve", "rest", "cancel"]
    if state["rounds"] < runtime.context.max_rounds:
        if state["request"]["intent"] == "PLAN":
            actions.append("revise")
            if draft.get("scope"):
                actions.append("shrink_step")
            if draft.get("scope") == "full" and len(draft["steps"]) > 1:
                actions.append("minimum")
        else:
            actions.extend(["reschedule", "detail"])
        if state["request"]["intent"] != "PLAN" and state["mission"]["minutes"] > 1:
            actions.append("shrink")
    d = ask("plan_approval", actions, draft=draft, guidance=draft["rationale"])
    if (d.draft_id, d.version) != (draft["id"], draft["version"]):
        raise Conflict("STALE_PLAN")
    if d.action in {"minimum", "shrink_step"}:
        edit = None
        if d.action == "shrink_step":
            source_id = d.changes.get("source_step_id")
            note = d.changes.get("barrier_note")
            if note is not None and (not isinstance(note, str) or len(note) > 500):
                raise Conflict("INVALID_CONDITIONS")
            fields = ("id", "task_id", "title", "minutes", "completion_criteria", "friction_score")
            steps = [{k: s[k] for k in fields} for s in draft["steps"]]
            source = next((s for s in steps if s["id"] == source_id), None)
            if not source:
                raise Conflict("UNKNOWN_STEP")
            edit = {
                "source": source,
                "steps": steps,
                "draft_id": draft["id"],
                "scope": draft["scope"],
                "barrier_note": note,
            }
        return {
            "step_edit": edit,
            "first_only": d.action == "minimum" or draft["scope"] == "first_action",
            "route": "detail_input",
            "issue": "",
            "rounds": state["rounds"] + 1,
        }
    if d.action in {"detail", "revise"}:
        r = apply_conditions(state["request"], d.changes)
        if d.action == "detail" and not d.changes.get("tasks"):
            focus = r.get("focus_task_id")
            if focus:
                selected = {focus}
                for task in reversed(task_order(GoalRequest.model_validate(r))):
                    if task.id in selected:
                        selected.update(task.depends_on)
                r = {**r, "tasks": [t for t in r["tasks"] if t["id"] in selected]}
            else:
                r = {**r, "tasks": draft["tasks"], "focus_task_id": None}
        return {
            "first_only": False,
            "step_edit": None,
            "detail_origin": draft
            if d.action == "detail" and draft.get("value_practice")
            else state.get("detail_origin", {}),
            "request": {**r, "intent": "PLAN"},
            "route": "detail_input",
            "issue": "",
            "rounds": state["rounds"] + 1,
        }
    if d.action == "approve":
        return {"route": "commit"}
    if d.action == "shrink":
        return await smaller(state, runtime.context)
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
        plan = ctx.records.commit(ctx.user, ctx.thread, state["draft"])
    except Conflict as exc:
        if str(exc) == "MISSION_ALREADY_CONFIRMED":
            return finish("EXISTING_MISSION", plan=ctx.records.daily_plan(ctx.user, state["day"]))
        if str(exc) == "HABIT_CHANGED":
            return finish("DEFERRED", reason="HABIT_CHANGED")
        if str(exc) != "CALENDAR_CHANGED":
            raise
        if state["rounds"] >= ctx.max_rounds:
            return finish("DEFERRED", reason="CALENDAR_CHANGED")
        if state["request"]["intent"] == "PLAN":
            return {
                "route": "detail_input",
                "issue": "CALENDAR_CHANGED",
                "rounds": state["rounds"] + 1,
            }
        return {"route": "schedule", "rounds": state["rounds"] + 1}
    return finish("CONFIRMED", plan=plan)


async def review(state, runtime: Runtime[Context]):
    ctx, r, h = runtime.context, state["request"], state["habit"]
    if r["intent"] in {"CHAT", "HABIT_CHAT"}:
        reply = await advise(
            ctx,
            "habit",
            {"task": "습관에 대한 짧은 질문", "habit": h.get("title"), "message": r["message"]},
            Insight,
            Insight(summary="오늘 해볼 행동이나 실천하면서 어려웠던 점을 알려 주세요."),
            history_tool(ctx, h["id"]) if h else None,
        )
        return finish("REPLIED", reply=reply.summary)
    missed = r.get("outcome") == "missed"
    talk = state.get("talk") or [{"role": "user", "text": r["message"]}]
    if missed:
        result = await barrier_review(ctx, h, talk, history_tool(ctx, h["id"]))
        actions = ["replan", "record", "rest"]
        if sum(t["role"] == "user" for t in talk) < REVIEW_TURNS:
            actions.insert(0, "reply")
        payload = {**result.model_dump(), "talk": talk}
    else:
        result = await advise(
            ctx,
            "habit",
            {
                "task": "회고에 답하고 다음 선택 안내",
                "habit": h["title"],
                "experience": r["message"],
            },
            Insight,
            Insight(summary="오늘의 경험을 남기거나 다음 행동을 조정해 볼까요?"),
            history_tool(ctx, h["id"]),
        )
        actions, payload = ["record", "rest", "replan"], result.model_dump()
    d = ask("review", actions, review=payload, guidance=result.summary)
    if d.action == "reply":
        message = d.changes.get("message")
        # Ask again instead of failing: an error here would leave this interrupt unanswerable.
        if not isinstance(message, str) or not message.strip() or len(message) > 500:
            return {"route": "review", "talk": talk}
        said = {"role": "user", "text": message.strip()}
        return {"route": "review", "talk": [*talk, {"role": "agent", "text": result.summary}, said]}
    # Reflections feed later missions through the history tool, so keep what the person said.
    experience = "\n".join(t["text"] for t in talk if t["role"] == "user")
    if missed:
        experience = f"[하지 못한 날] {experience}"
    if d.action == "replan" and "next_day" in d.changes:
        try:
            day = date.fromisoformat(d.changes["next_day"])
            if day <= date.fromisoformat(state["day"]):
                raise ValueError("Choose a later practice day")
            source = ctx.records.daily_plan(ctx.user, state["day"])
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
        ctx.records.record_review(
            ctx.user,
            ctx.thread,
            experience,
            result.model_dump(),
            d.action,
            habit=h["id"],
            day=state["day"],
        )
        if existing := ctx.records.daily_plan(ctx.user, day.isoformat()):
            return finish("CONFIRMED", plan=existing)
        return {
            "route": "mission",
            "day": day.isoformat(),
            "repeat_of": source["id"]
            if (practice.action == previous["title"] or d.changes.get("smaller") is True)
            else None,
            # The new practice takes the place of the one that didn't happen.
            "replaces": source["id"] if missed else None,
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
    ctx.records.record_review(
        ctx.user,
        ctx.thread,
        experience,
        result.model_dump(),
        d.action,
        habit=h["id"],
        day=state["day"],
    )
    if d.action == "replan":
        updated = apply_conditions(r, d.changes)
        day = updated["windows"][0]["start"][:10] if updated["windows"] else state["day"]
        existing = ctx.records.daily_plan(ctx.user, day)
        if existing:
            return finish("CONFIRMED", plan=existing)
        return {"route": "context", "request": updated, "day": day}
    return finish("RESTING" if d.action == "rest" else "REVIEWED", review=result.model_dump())


def build_main_graph(checkpointer):
    graph = StateGraph(HabitState, context_schema=Context)
    nodes = {
        "safe": ("SafetyGuardNode", safety),
        "readiness": ("ReadinessCheckNode", readiness),
        "detail_input": ("DetailRequestNode", detail_input),
        "detail": ("DetailedPlanSubgraph", build_detail_graph()),
        "detail_draft": ("DetailDraftNode", detail_draft),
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
        "safe": ["readiness", "end"],
        "readiness": ["stage", "readiness", "end"],
        "detail_input": ["stage", "detail_input", "detail", "end"],
        "detail_draft": ["detail_input", "confirm"],
        "stage": ["detail_input", "context", "setup", "mission", "review", "end"],
        "context": ["context", "setup", "mission", "schedule", "end"],
        "setup": ["setup", "mission", "end"],
        "mission": ["schedule", "end"],
        "schedule": ["mission", "context", "confirm", "end"],
        "confirm": ["detail_input", "commit", "schedule", "mission", "end"],
        "commit": ["detail_input", "end", "schedule"],
        "review": ["review", "context", "mission", "end"],
    }
    for name, fn in nodes.values():
        graph.add_node(name, fn)
    graph.add_edge("DetailedPlanSubgraph", "DetailDraftNode")
    graph.add_edge(START, nodes["safe"][0])
    for key, choices in routes.items():
        graph.add_conditional_edges(
            nodes[key][0],
            lambda state: state["route"],
            {k: END if k == "end" else nodes[k][0] for k in choices},
        )
    return graph.compile(checkpointer=checkpointer, name="Main Workflow")
