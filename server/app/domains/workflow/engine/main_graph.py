"""Minimal Behavioral Activation Workflow: 3 Pure Core Nodes, 2 Clinical Agent Subgraphs.

Top-level nodes (get_graph(xray=False)):
  - START conditional routing -> ActionShapingNode | ReflectionNode
  1. ActionShapingNode   - Agent 1 subgraph (ActionShapingLLM -> AllocateAndValidateMVA)
  2. ProposalConfirmNode - Single HITL approval & atomic plan commit
  3. ReflectionNode      - Agent 2 subgraph (ReadHabitContext -> BarrierReflectionLLM -> ReviewInterrupt)
"""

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
    advise,
    barrier_review,
    first_action,
    history_tool,
    suggest_habits,
)
from .allocation import allocate, free_windows, task_order
from .context import Context
from .schemas import Insight, Step, StepBuilderInput, StepBuilderOutput


class ActionState(TypedDict, total=False):
    request: dict
    route: str
    day: str
    habit: dict
    mission: dict
    talk: list[dict]
    barrier: dict
    shaping: dict
    reflection: dict
    draft: dict
    version: int
    rounds: int
    limit: int
    issue: str
    preconfirmed: bool
    result: dict


# Keep backwards-compatible alias for any external type imports.
HabitState = ActionState

# A missed-practice review hears at most this many messages before the person decides.
REVIEW_TURNS = 3

DETAIL_GUIDANCE = {
    "PROFILE_REQUIRED": "이 과업을 통해 챙기고 싶은 가치를 선택해 주세요.",
    "AVAILABILITY_REQUIRED": "이 과업에 쓸 수 있는 시간대를 선택해 주세요.",
    "CALENDAR_CHANGED": "승인하는 동안 일정이 바뀌었어요. 사용할 시간대를 다시 확인해 주세요.",
    "INSUFFICIENT_TIME": "마감 전에 모든 단계를 넣기 어려워요. 과업을 줄이거나 시간을 더 골라 주세요.",
    "INVALID_STEP_REFERENCES": "단계와 원래 과업을 연결하지 못했어요. 계획할 과업을 다시 확인해 주세요.",
    "TASK_DURATION_CHANGED": "단계별 시간을 합하면 원래 과업 시간과 달라요. 과업 시간을 확인해 주세요.",
    "INVALID_PROPOSAL": "단계를 정리하지 못했어요. 다시 시도하거나 첫 행동만 정할 수 있어요.",
    "PLANNER_TIMEOUT": "단계 제안이 늦어지고 있어요. 다시 시도하거나 첫 행동만 정할 수 있어요.",
}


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


def resolve_day(request: dict) -> str:
    return request.get("local_day") or (
        request["windows"][0]["start"][:10]
        if request["windows"]
        else datetime.now(UTC).date().isoformat()
    )


def route_intent(state: ActionState) -> str:
    """START conditional router: dispatch directly to Action Shaping or Reflection."""
    intent = state["request"]["intent"]
    return "reflect" if intent in {"CHAT", "HABIT_CHAT", "REVIEW", "HABIT_REVIEW"} else "shape"


# ==============================================================================
# 1. ACTION SHAPING NODE (Agent 1 Subgraph: ActionShapingLLM -> AllocateAndValidateMVA)
# ==============================================================================


async def smaller_mission(state: ActionState, ctx: Context) -> dict:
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
        "action-shaping",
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
    return {**m, **reduced.model_dump(), "minutes": min(minutes, reduced.minutes)}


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


def assemble_steps(planner_input: dict, proposal: dict, edit: dict | None) -> list[dict]:
    generated = proposal["steps"]
    first = generated[0]
    if first["minutes"] > planner_input["first_minutes_limit"] or first["friction_score"] > 2:
        raise Conflict("INVALID_PROPOSAL")
    if {s["task_id"] for s in generated} != {t["id"] for t in planner_input["tasks"]}:
        raise Conflict("INVALID_STEP_REFERENCES")
    if planner_input["scope"] == "first_action" and len(generated) != 1:
        raise Conflict("INVALID_PROPOSAL")
    if not edit:
        return generated
    source = edit["source"]
    if len(generated) > 3 or first["title"].strip() == source["title"].strip():
        raise Conflict("INVALID_PROPOSAL")
    if edit["scope"] == "full" and sum(s["minutes"] for s in generated) != source["minutes"]:
        raise Conflict("TASK_DURATION_CHANGED")
    replacements = [
        {
            **s,
            "id": hashlib.sha256(f"{edit['draft_id']}:{source['id']}:{i}".encode()).hexdigest()[
                :24
            ],
        }
        for i, s in enumerate(generated)
    ]
    steps = []
    for s in edit["steps"]:
        steps.extend(replacements if s["id"] == source["id"] else [s])
    return steps


async def _shape_plan_steps(state: ActionState, ctx: Context, r: dict, h: dict, day: str) -> dict:
    b = dict(state.get("barrier") or {})
    if state["rounds"] >= ctx.max_rounds and state.get("issue"):
        return {
            **finish("DEFERRED", reason="REVISION_LIMIT"),
            "day": day,
            "habit": h,
            "shaping": {"skip": True},
        }
    if not r["profile"]["values"]:
        values = h.get("profile", {}).get("values", [])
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
            and not b.get("first_only")
            and r.get("energy") != "low"
        ):
            actions.append("minimum")
        d = ask("conditions", actions, reason=issue, guidance=DETAIL_GUIDANCE[issue])
        if d.action == "minimum":
            return {
                "request": r,
                "day": day,
                "habit": h,
                "route": "retry",
                "issue": "",
                "barrier": {**b, "step_edit": None, "first_only": True},
                "rounds": state["rounds"] + 1,
                "shaping": {"skip": True},
            }
        if d.action == "first_step":
            return {
                "request": {**r, "intent": "HABIT"},
                "day": day,
                "habit": h,
                "route": "retry",
                "issue": "",
                "barrier": {},
                "shaping": {"skip": True},
            }
        if d.action != "update":
            return {
                **finish("RESTING" if d.action == "rest" else "DEFERRED"),
                "day": day,
                "habit": h,
                "shaping": {"skip": True},
            }
        return {
            "request": apply_conditions(r, d.changes),
            "day": day,
            "habit": h,
            "barrier": {**b, "step_edit": None},
            "issue": "",
            "rounds": state["rounds"] + 1,
            "route": "retry",
            "shaping": {"skip": True},
        }

    done = {t["id"] for t in r["tasks"] if ctx.records.done(ctx.user, t)}
    tasks = [
        {**t, "depends_on": [dep for dep in t["depends_on"] if dep not in done]}
        for t in r["tasks"]
        if t["id"] not in done
    ]
    if not tasks:
        options = await suggest_habits(ctx, r["profile"], r["goals"])
        d = ask("topic_choice", ["select", "defer"], topics=options.model_dump()["items"])
        if d.action == "defer":
            return {**finish("DEFERRED"), "day": day, "habit": h, "shaping": {"skip": True}}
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
    r = {**r, "tasks": tasks, "focus_task_id": focus}

    parsed = GoalRequest.model_validate(r)
    edit = b.get("step_edit")
    source = edit["source"] if edit else None
    scope = (
        edit["scope"]
        if edit
        else ("first_action" if b.get("first_only") or parsed.energy == "low" else "full")
    )
    ordered = task_order(parsed)
    if source:
        selected_tasks = [next(t for t in ordered if t.id == source["task_id"])]
    elif scope == "first_action":
        ready = [t for t in ordered if not t.depends_on]
        selected_tasks = [next((t for t in ready if t.id == parsed.focus_task_id), ready[0])]
    else:
        selected_tasks = ordered

    busy = ctx.records.busy(ctx.user, parsed.replaces_plan_id)
    free = free_windows(parsed.windows, busy)
    deadline = selected_tasks[0].deadline
    longest = max(
        (
            int(((min(w.end, deadline) if deadline else w.end) - w.start).total_seconds() // 60)
            for w in free
        ),
        default=0,
    )
    if longest < 1:
        return {
            "request": r,
            "day": day,
            "habit": h,
            "route": "",
            "shaping": {"mode": "plan", "issue": "INSUFFICIENT_TIME"},
        }

    limit = min(5, longest, selected_tasks[0].minutes)
    if source:
        limit = min(limit, max(1, source["minutes"] // 2))
    planner_input = StepBuilderInput(
        values=parsed.profile.values,
        goals=parsed.goals,
        tasks=selected_tasks,
        windows=free,
        mode=parsed.mode,
        energy=parsed.energy,
        scope=scope,
        trigger_mode="downscale" if edit else "initial",
        first_minutes_limit=limit,
        source_step=source,
        barrier_note=edit.get("barrier_note") if edit else None,
        completed_occurrences=ctx.records.completed_counts(
            ctx.user, [t.id for t in selected_tasks]
        ),
    ).model_dump(mode="json")

    try:
        proposal = await ctx.infer(
            "Action Shaping Agent",
            "Turn the selected task into observable actions tied to its value. Write a concrete "
            "verb, a matching visible completion criterion and estimated friction (1–5) for each. "
            "The first action must fit first_minutes_limit and friction <= 2. "
            "In full scope preserve each task's total minutes. In first_action scope propose only "
            "one small action even if time remains. For downscale rewrite only source_step as "
            "1–3 smaller actions; in full scope their durations must sum to source_step.minutes. "
            "Use barrier_note only when provided. Preserve the user's original task.",
            planner_input,
            StepBuilderOutput,
        )
    except TimeoutError:
        return {
            "request": r,
            "day": day,
            "habit": h,
            "route": "",
            "shaping": {"mode": "plan", "issue": "PLANNER_TIMEOUT"},
        }
    except ValidationError:
        return {
            "request": r,
            "day": day,
            "habit": h,
            "route": "",
            "shaping": {"mode": "plan", "issue": "INVALID_PROPOSAL"},
        }

    return {
        "request": r,
        "day": day,
        "habit": h,
        "route": "",
        "shaping": {"mode": "plan", "planner_input": planner_input, "proposal": proposal},
    }


async def action_shaping_llm(state: ActionState, runtime: Runtime[Context]):
    ctx, r = runtime.context, state["request"]
    if ctx.records.supported(ctx.user) or ctx.safety_check(r):
        if not ctx.records.supported(ctx.user):
            ctx.records.enter_support(ctx.user)
        return {**finish("SUPPORT"), "shaping": {"skip": True}}

    initial_entry = "day" not in state
    day = state.get("day") or resolve_day(r)
    h = state.get("habit") if "habit" in state else (ctx.records.habit(ctx.user) or {})

    if initial_entry and r["intent"] != "PLAN":
        existing = ctx.records.daily_plan(ctx.user, day)
        if existing and r.get("habit_entry"):
            return {
                **finish("EXISTING_MISSION", plan=existing),
                "day": day,
                "habit": h,
                "shaping": {"skip": True},
            }
        if existing and r["intent"] != "HABIT_SETUP":
            return {
                **finish("CONFIRMED", plan=existing),
                "day": day,
                "habit": h,
                "shaping": {"skip": True},
            }

    if r["intent"] == "PLAN":
        return await _shape_plan_steps(state, ctx, r, h, day)

    b = dict(state.get("barrier") or {})
    preconfirmed = bool(state.get("preconfirmed"))

    if b.get("time_only") and state.get("mission"):
        b.pop("time_only", None)
        return {"day": day, "habit": h, "barrier": b, "route": "", "shaping": {"mode": "habit"}}

    if b.get("shrink") and state.get("mission"):
        b.pop("shrink", None)
        reduced = await smaller_mission({**state, "habit": h}, ctx)
        return {
            "day": day,
            "habit": h,
            "mission": reduced,
            "barrier": b,
            "issue": "",
            "route": "",
            "shaping": {"mode": "habit"},
        }

    need_setup = (not h or r["intent"] == "HABIT_SETUP") and not b.get("setup_done")
    has_cue_path = bool(
        (need_setup and r.get("habit_entry"))
        or (not need_setup and (b.get("practice") or h.get("practice")))
    )

    issue = state.get("issue")
    if not issue and not has_cue_path:
        if not h and not r["profile"]["values"]:
            issue = "PROFILE_REQUIRED"
        elif not r["calendar_known"] or not r["windows"]:
            issue = "AVAILABILITY_REQUIRED"

    if issue:
        if state["rounds"] >= ctx.max_rounds:
            return {
                **finish("DEFERRED", reason=issue),
                "day": day,
                "habit": h,
                "shaping": {"skip": True},
            }
        actions = ["update", "rest", "defer"]
        if issue == "INSUFFICIENT_TIME" and state.get("mission", {}).get("minutes", 0) > 1:
            actions.append("shrink")
        d = ask(
            "conditions",
            actions,
            reason=issue,
            guidance="사용할 수 있는 시간이나 가치를 알려 주세요. 오늘은 쉬어도 괜찮아요.",
        )
        if d.action == "shrink":
            reduced = await smaller_mission({**state, "habit": h}, ctx)
            return {
                "day": day,
                "habit": h,
                "mission": reduced,
                "rounds": state["rounds"] + 1,
                "issue": "",
                "route": "",
                "preconfirmed": False,
                "shaping": {"mode": "habit"},
            }
        if d.action != "update":
            return {
                **finish("RESTING" if d.action == "rest" else "DEFERRED"),
                "day": day,
                "habit": h,
                "shaping": {"skip": True},
            }
        updated = apply_conditions(r, d.changes)
        if "windows" in d.changes:
            b["exact_start"] = None
        next_day = updated.get("local_day") or (
            updated["windows"][0]["start"][:10] if updated["windows"] else day
        )
        if (
            issue == "INSUFFICIENT_TIME"
            and updated["windows"]
            and updated["calendar_known"]
            and state.get("mission")
        ):
            return {
                "request": updated,
                "day": next_day,
                "habit": h,
                "rounds": state["rounds"] + 1,
                "issue": "",
                "route": "",
                "barrier": b,
                "preconfirmed": False,
                "shaping": {"mode": "habit"},
            }
        return {
            "request": updated,
            "day": next_day,
            "habit": h,
            "rounds": state["rounds"] + 1,
            "issue": "",
            "barrier": b,
            "preconfirmed": False,
            "route": "retry",
            "shaping": {"skip": True},
        }

    if need_setup:
        if entry := r.get("habit_entry"):
            proposal, facts = await first_action(ctx, entry, r["profile"], r["tasks"])
            d = ask(
                "first_action",
                ["approve", "select", "revise", "defer"],
                proposal=proposal.model_dump(),
                scene=entry["scene"],
                scene_facts=facts.model_dump(),
                guidance="이어갈 목표와 한 번 해볼 행동을 확인해 주세요.",
            )
            if d.action == "defer":
                return {**finish("DEFERRED"), "day": day, "habit": h, "shaping": {"skip": True}}
            try:
                if d.action == "revise":
                    updated = HabitEntry.model_validate({**entry, **d.changes})
                    return {
                        "request": {**r, "habit_entry": updated.model_dump(mode="json")},
                        "day": day,
                        "habit": h,
                        "route": "retry",
                        "shaping": {"skip": True},
                    }
                changes = dict(d.changes)
                start = selected_start(changes.pop("start_at", entry.get("start_at")), day)
                if start:
                    changes["cue"] = ""
                practice = PracticeAction.model_validate({**proposal.model_dump(), **changes})
            except ValueError as exc:
                raise Conflict("INVALID_CONDITIONS") from exc

            new_habit = {
                "id": hashlib.sha256(encode([ctx.thread, "practice"]).encode()).hexdigest()[:24],
                "title": practice.goal,
                "minutes": practice.minutes,
                "practice": practice.model_dump(),
                "profile": {**r["profile"], "values": [entry["value"]], "area": entry["area"]},
            }
            if existing := ctx.records.daily_plan(ctx.user, day):
                return {
                    **finish("EXISTING_MISSION", plan=existing),
                    "day": day,
                    "habit": h,
                    "shaping": {"skip": True},
                }
            if not ctx.records.save_habit(ctx.user, new_habit, h.get("id")):
                return {
                    **finish("DEFERRED", reason="HABIT_CHANGED"),
                    "day": day,
                    "habit": h,
                    "shaping": {"skip": True},
                }
            h = new_habit
            b = {
                **b,
                "practice": practice.model_dump(),
                "exact_start": start,
                "setup_done": True,
            }
            preconfirmed = d.action == "approve"
        else:
            profile = r["profile"]
            if not profile["values"] and h:
                profile = h["profile"]
            options = await suggest_habits(ctx, profile, r["goals"])
            d = ask(
                "topic_choice",
                ["select", "defer"],
                topics=options.model_dump()["items"],
                guidance="일상에서 반복해 보고 싶은 행동을 하나 골라 주세요.",
            )
            if d.action == "defer":
                return {**finish("DEFERRED"), "day": day, "habit": h, "shaping": {"skip": True}}
            choice = next((x for x in options.items if x.id == d.topic_id), None)
            if choice is None:
                raise Conflict("UNKNOWN_TOPIC")
            new_habit = {
                "id": hashlib.sha256(encode([ctx.thread, choice.id]).encode()).hexdigest()[:24],
                "title": choice.title,
                "minutes": choice.minutes,
                "profile": profile,
            }
            if not ctx.records.save_habit(ctx.user, new_habit, h.get("id")):
                return {
                    **finish("DEFERRED", reason="HABIT_CHANGED"),
                    "day": day,
                    "habit": h,
                    "shaping": {"skip": True},
                }
            if existing := ctx.records.daily_plan(ctx.user, day):
                return {
                    **finish("CONFIRMED", plan=existing, habit=new_habit),
                    "day": day,
                    "habit": new_habit,
                    "shaping": {"skip": True},
                }
            h = new_habit
            b = {**b, "setup_done": True}

    focus = next((t for t in r["tasks"] if t["id"] == r.get("focus_task_id")), None)
    if focus and (
        ctx.records.done(ctx.user, focus)
        or any(
            not ctx.records.done(ctx.user, t) for t in r["tasks"] if t["id"] in focus["depends_on"]
        )
    ):
        return {
            **finish("DEFERRED", reason="TASK_UNAVAILABLE"),
            "day": day,
            "habit": h,
            "shaping": {"skip": True},
        }

    practice = b.get("practice") or h.get("practice")
    if practice and not focus:
        minutes = min(practice["minutes"], state.get("limit", 60))
        if r.get("energy") == "low":
            minutes = min(minutes, 5)
        mission = {
            "title": practice["action"],
            "minutes": minutes,
            "cue": practice["cue"],
            "rationale": practice["goal"],
        }
        if b.pop("auto_shrink", None):
            mission = await smaller_mission({**state, "habit": h, "mission": mission}, ctx)
    else:
        title = focus["title"] if focus else h["title"]
        limit = min(state.get("limit", 60), focus["minutes"] if focus else h["minutes"])
        if r.get("energy") == "low" or state["rounds"] >= ctx.max_rounds:
            limit = min(limit, 5)
        history = [] if focus else ctx.records.habit_history(ctx.user, h["id"])
        last_pleasure = history[0].get("after", {}).get("pleasure") if history else None
        rationale = f"직접 선택한 {'과업' if focus else '습관'}을 오늘 가능한 크기로 제안했어요."
        if last_pleasure:
            rationale = f"최근 실천 후 즐거움을 {last_pleasure}점으로 기록했어요."
        default = Mission(title=title, minutes=limit, rationale=rationale)
        suggestion = await advise(
            ctx,
            "action-shaping",
            {
                "task": "오늘 실천할 행동 한 가지",
                "habit": title,
                "value": h["profile"]["values"],
                "limit_minutes": limit,
                "energy": r.get("energy"),
                "last_pleasure": last_pleasure,
            },
            Mission,
            default,
        )
        mission = {**suggestion.model_dump(), "minutes": min(suggestion.minutes, limit)}

    return {
        "day": day,
        "habit": h,
        "mission": mission,
        "barrier": b,
        "preconfirmed": preconfirmed,
        "issue": "",
        "route": "",
        "shaping": {"mode": "habit"},
    }


def allocate_and_validate(state: ActionState, runtime: Runtime[Context]):
    shaping = state.get("shaping") or {}
    if shaping.get("skip"):
        return {}

    ctx, r = runtime.context, state["request"]
    b = state.get("barrier") or {}

    if shaping.get("mode") == "plan":
        issue = shaping.get("issue")
        if not issue:
            revision, busy = ctx.records.calendar_snapshot(ctx.user, r.get("replaces_plan_id"))
            planner_input = shaping["planner_input"]
            scope = planner_input["scope"]
            try:
                actions = assemble_steps(planner_input, shaping["proposal"], b.get("step_edit"))
                alloc_req = r
                if scope == "first_action":
                    original = next(t for t in r["tasks"] if t["id"] == actions[0]["task_id"])
                    alloc_req = {
                        **r,
                        "tasks": [{**original, "minutes": actions[0]["minutes"]}],
                        "focus_task_id": None,
                    }
                proposal = {"steps": [{k: a[k] for k in Step.model_fields} for a in actions]}
                steps = allocate(alloc_req, proposal, busy)
                by_id = {s["id"]: s for s in actions}
                for index, step in enumerate(steps):
                    action = by_id[step["id"]]
                    step.update(
                        completion_criteria=action["completion_criteria"],
                        friction_score=action["friction_score"],
                        is_mva=index == 0,
                    )
                if steps[0]["minutes"] > 5 or steps[0]["friction_score"] > 2:
                    raise Conflict("INVALID_PROPOSAL")
                if scope == "first_action":
                    steps[0]["points"] = max(1, 80 * steps[0]["minutes"] // original["minutes"])
            except Conflict as exc:
                issue = str(exc)
            except ValidationError:
                issue = "INVALID_PROPOSAL"
            else:
                minutes = sum(step["minutes"] for step in steps)
                guidance = (
                    "오늘은 첫 행동 하나만 정해요. 원래 과업은 이어서 할 수 있어요."
                    if scope == "first_action"
                    else f"선택한 시간대에 {len(steps)}단계를 배치했어요. 모두 {minutes}분이에요."
                )
                origin = b.get("detail_origin") or {}
                practice_meta = {}
                if origin.get("tasks") == r["tasks"]:
                    practice_meta = {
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
                        **practice_meta,
                        "steps": steps,
                        "scope": scope,
                        "calendar_revision": revision,
                        "tasks": r["tasks"],
                        "replaces_plan_id": r.get("replaces_plan_id"),
                        "rationale": guidance,
                    },
                )
                return {"draft": draft, "version": version, "issue": "", "route": "confirm"}
        return {"issue": issue, "preconfirmed": False, "route": "retry"}

    # Mode "habit": deterministic slot allocation without a Schedule LLM.
    h, m = state["habit"], dict(state["mission"])
    if state["rounds"] >= ctx.max_rounds and m["minutes"] > 5:
        m["minutes"] = 5
    chosen = next((t for t in r["tasks"] if t["id"] == r.get("focus_task_id")), {})
    task = Task(
        id="mission-" + h["id"],
        occurrence=state["day"],
        title=m["title"],
        minutes=m["minutes"],
        deadline=chosen.get("deadline"),
    ).model_dump(mode="json")

    exact_start = b.get("exact_start")
    if exact_start:
        start = datetime.fromisoformat(exact_start)
        end = start + timedelta(minutes=m["minutes"])
        windows = [Window.model_validate(window) for window in r["windows"]]
        if windows and not any(window.start <= start and end <= window.end for window in windows):
            return {"route": "retry", "issue": "INSUFFICIENT_TIME", "preconfirmed": False}
        r = {
            **r,
            "calendar_known": True,
            "windows": [{"start": start.isoformat(), "end": end.isoformat()}],
        }

    if "cue" in m and not (r["calendar_known"] and r["windows"]):
        revision = ctx.records.revision(ctx.user)
        selected = {
            "id": "today",
            "task_id": task["id"],
            "title": task["title"],
            "minutes": task["minutes"],
            "points": 80,
            "start": None,
            "end": None,
        }
    else:
        revision, busy = ctx.records.calendar_snapshot(ctx.user)
        slots = candidate_slots(r, state["day"], task, busy)
        if not slots:
            if state["rounds"] >= ctx.max_rounds:
                return finish("DEFERRED", reason="INSUFFICIENT_TIME")
            return {"route": "retry", "issue": "INSUFFICIENT_TIME", "preconfirmed": False}
        selected = slots[0]

    version = state["version"] + 1
    draft = ctx.records.draft(
        ctx.user,
        ctx.thread,
        version,
        {
            "steps": [selected],
            "tasks": [task],
            "replaces_plan_id": b.get("replaces"),
            "habit_id": h["id"],
            "mission_day": state["day"],
            "value_practice": bool(h.get("profile", {}).get("values"))
            and not r.get("focus_task_id"),
            "repeat_of": b.get("repeat_of"),
            "focus_task_id": r.get("focus_task_id"),
            "calendar_revision": revision,
            "rationale": m["rationale"],
            "cue": m.get("cue"),
        },
    )
    return {"mission": m, "draft": draft, "version": version, "route": "confirm"}


def build_action_shaping_node():
    sg = StateGraph(ActionState, context_schema=Context)
    sg.add_node("ActionShapingLLM", action_shaping_llm)
    sg.add_node("AllocateAndValidateMVA", allocate_and_validate)
    sg.add_edge(START, "ActionShapingLLM")
    sg.add_conditional_edges(
        "ActionShapingLLM",
        lambda s: (
            "retry"
            if s.get("route") == "retry"
            else ("end" if s.get("shaping", {}).get("skip") else "allocate")
        ),
        {"retry": "ActionShapingLLM", "allocate": "AllocateAndValidateMVA", "end": END},
    )
    sg.add_conditional_edges(
        "AllocateAndValidateMVA",
        lambda s: "retry" if s.get("route") == "retry" else "done",
        {"retry": "ActionShapingLLM", "done": END},
    )
    return sg.compile(name="ActionShapingNode")


# ==============================================================================
# 2. PROPOSAL CONFIRM NODE (Single HITL Approval + Atomic DB Commit)
# ==============================================================================


def _commit_draft(ctx: Context, state: ActionState, draft: dict) -> dict:
    try:
        plan = ctx.records.commit(ctx.user, ctx.thread, draft)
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
                "route": "revise",
                "issue": "CALENDAR_CHANGED",
                "preconfirmed": False,
                "rounds": state["rounds"] + 1,
            }
        return {
            "route": "revise",
            "preconfirmed": False,
            "barrier": {**(state.get("barrier") or {}), "time_only": True},
            "rounds": state["rounds"] + 1,
        }
    return finish("CONFIRMED", plan=plan)


async def proposal_confirm(state: ActionState, runtime: Runtime[Context]):
    ctx, draft = runtime.context, state["draft"]
    if state.get("preconfirmed"):
        return _commit_draft(ctx, state, draft)

    b = dict(state.get("barrier") or {})
    actions = ["approve", "rest", "cancel"]
    if state["rounds"] < ctx.max_rounds:
        if state["request"]["intent"] == "PLAN":
            actions.append("revise")
            if draft.get("scope"):
                actions.append("shrink_step")
            if draft.get("scope") == "full" and len(draft["steps"]) > 1:
                actions.append("minimum")
        else:
            actions.extend(["reschedule", "detail"])
            if state["mission"]["minutes"] > 1:
                actions.append("shrink")

    d = ask("plan_approval", actions, draft=draft, guidance=draft["rationale"])
    if (d.draft_id, d.version) != (draft["id"], draft["version"]):
        raise Conflict("STALE_PLAN")

    if d.action == "approve":
        return _commit_draft(ctx, state, draft)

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
            "barrier": {
                **b,
                "step_edit": edit,
                "first_only": d.action == "minimum" or draft["scope"] == "first_action",
            },
            "route": "revise",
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
        detail_origin = (
            draft
            if d.action == "detail" and draft.get("value_practice")
            else b.get("detail_origin", {})
        )
        return {
            "barrier": {
                **b,
                "first_only": False,
                "step_edit": None,
                "detail_origin": detail_origin,
            },
            "request": {**r, "intent": "PLAN"},
            "route": "revise",
            "issue": "",
            "rounds": state["rounds"] + 1,
        }

    if d.action == "shrink":
        return {
            "barrier": {**b, "shrink": True},
            "rounds": state["rounds"] + 1,
            "route": "revise",
        }

    if d.action == "reschedule":
        if not d.changes.get("windows"):
            raise Conflict("AVAILABILITY_REQUIRED")
        return {
            "request": apply_conditions(
                state["request"], {"windows": d.changes["windows"], "calendar_known": True}
            ),
            "barrier": {**b, "time_only": True, "exact_start": None},
            "rounds": state["rounds"] + 1,
            "route": "revise",
        }

    return finish("RESTING" if d.action == "rest" else "CANCELLED")


# ==============================================================================
# 3. REFLECTION NODE (Agent 2 Subgraph: ReadHabitContext -> BarrierReflectionLLM -> ReviewInterrupt)
# ==============================================================================


def read_habit_context(state: ActionState, runtime: Runtime[Context]):
    ctx, r = runtime.context, state["request"]
    if ctx.records.supported(ctx.user) or ctx.safety_check(r):
        if not ctx.records.supported(ctx.user):
            ctx.records.enter_support(ctx.user)
        return {**finish("SUPPORT"), "reflection": {"mode": "skip"}}

    day = state.get("day") or resolve_day(r)
    h = state.get("habit") if "habit" in state else (ctx.records.habit(ctx.user) or {})
    if r["intent"] in {"REVIEW", "HABIT_REVIEW"} and not h:
        return {
            **finish("DEFERRED", reason="HABIT_REQUIRED"),
            "day": day,
            "habit": h,
            "reflection": {"mode": "skip"},
        }
    if r["intent"] in {"CHAT", "HABIT_CHAT"}:
        return {"day": day, "habit": h, "reflection": {"mode": "run"}}
    talk = state.get("talk") or [{"role": "user", "text": r["message"]}]
    return {"day": day, "habit": h, "talk": talk, "reflection": {"mode": "run"}}


async def barrier_reflection_llm(state: ActionState, runtime: Runtime[Context]):
    ctx, r, h = runtime.context, state["request"], state["habit"]
    reader = history_tool(ctx, h["id"]) if h else None
    if r["intent"] in {"CHAT", "HABIT_CHAT"}:
        reply = await advise(
            ctx,
            "reflection",
            {"task": "습관에 대한 짧은 질문", "habit": h.get("title"), "message": r["message"]},
            Insight,
            Insight(summary="오늘 해볼 행동이나 실천하면서 어려웠던 점을 알려 주세요."),
            reader,
        )
        return {**finish("REPLIED", reply=reply.summary), "reflection": {"mode": "replied"}}

    talk = state["talk"]
    if r.get("outcome") == "missed":
        result = await barrier_review(ctx, h, talk, reader)
        actions = ["replan", "record", "rest"]
        if sum(t["role"] == "user" for t in talk) < REVIEW_TURNS:
            actions.insert(0, "reply")
        payload = {**result.model_dump(), "talk": talk}
    else:
        result = await advise(
            ctx,
            "reflection",
            {
                "task": "회고에 답하고 다음 선택 안내",
                "habit": h["title"],
                "experience": r["message"],
            },
            Insight,
            Insight(summary="오늘의 경험을 남기거나 다음 행동을 조정해 볼까요?"),
            reader,
        )
        actions, payload = ["record", "rest", "replan"], result.model_dump()

    return {
        "reflection": {
            "mode": "ask",
            "actions": actions,
            "payload": payload,
            "summary": result.summary,
            "raw": result.model_dump(),
        }
    }


def review_interrupt(state: ActionState, runtime: Runtime[Context]):
    ctx, r, h = runtime.context, state["request"], state["habit"]
    ref = state["reflection"]
    talk = state["talk"]
    missed = r.get("outcome") == "missed"

    d = ask("review", ref["actions"], review=ref["payload"], guidance=ref["summary"])
    if d.action == "reply":
        message = d.changes.get("message")
        # Ask again instead of failing: an error here would leave this interrupt unanswerable.
        if not isinstance(message, str) or not message.strip() or len(message) > 500:
            return {"route": "reply", "talk": talk}
        said = {"role": "user", "text": message.strip()}
        return {
            "route": "reply",
            "talk": [*talk, {"role": "agent", "text": ref["summary"]}, said],
        }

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
            ref["raw"],
            d.action,
            habit=h["id"],
            day=state["day"],
        )
        if existing := ctx.records.daily_plan(ctx.user, day.isoformat()):
            return finish("CONFIRMED", plan=existing)
        return {
            "route": "replan",
            "day": day.isoformat(),
            "preconfirmed": bool(d.changes.get("confirm"))
            and not bool(d.changes.get("auto_shrink")),
            "barrier": {
                "setup_done": True,
                "auto_shrink": bool(d.changes.get("auto_shrink")),
                "practice": practice.model_dump(),
                "exact_start": start,
                "repeat_of": source["id"]
                if (practice.action == previous["title"] or d.changes.get("smaller") is True)
                else None,
                "replaces": source["id"] if missed else None,
            },
            "request": {
                **r,
                "intent": "HABIT",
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
        ref["raw"],
        d.action,
        habit=h["id"],
        day=state["day"],
    )
    if d.action == "replan":
        updated = apply_conditions(r, d.changes)
        day = updated["windows"][0]["start"][:10] if updated["windows"] else state["day"]
        if existing := ctx.records.daily_plan(ctx.user, day):
            return finish("CONFIRMED", plan=existing)
        return {
            "route": "replan",
            "request": {**updated, "intent": "HABIT"},
            "day": day,
            "barrier": {"setup_done": True},
        }
    return finish("RESTING" if d.action == "rest" else "REVIEWED", review=ref["raw"])


def build_reflection_node():
    sg = StateGraph(ActionState, context_schema=Context)
    sg.add_node("ReadHabitContext", read_habit_context)
    sg.add_node("BarrierReflectionLLM", barrier_reflection_llm)
    sg.add_node("ReviewInterrupt", review_interrupt)
    sg.add_edge(START, "ReadHabitContext")
    sg.add_conditional_edges(
        "ReadHabitContext",
        lambda s: "end" if s.get("reflection", {}).get("mode") == "skip" else "llm",
        {"llm": "BarrierReflectionLLM", "end": END},
    )
    sg.add_conditional_edges(
        "BarrierReflectionLLM",
        lambda s: s["reflection"]["mode"],
        {"ask": "ReviewInterrupt", "replied": END},
    )
    sg.add_conditional_edges(
        "ReviewInterrupt",
        lambda s: "reply" if s.get("route") == "reply" else "done",
        {"reply": "ReadHabitContext", "done": END},
    )
    return sg.compile(name="ReflectionNode")


# ==============================================================================
# 4. MAIN WORKFLOW GRAPH BUILDER (3 Pure Core Nodes)
# ==============================================================================


def build_main_graph(checkpointer):
    graph = StateGraph(ActionState, context_schema=Context)
    nodes = {
        "shape": ("ActionShapingNode", build_action_shaping_node()),
        "confirm": ("ProposalConfirmNode", proposal_confirm),
        "reflect": ("ReflectionNode", build_reflection_node()),
    }
    target_for = {
        "shape": "ActionShapingNode",
        "revise": "ActionShapingNode",
        "replan": "ActionShapingNode",
        "confirm": "ProposalConfirmNode",
        "reflect": "ReflectionNode",
        "end": END,
    }
    routes = {
        "shape": ["confirm", "end"],
        "confirm": ["revise", "end"],
        "reflect": ["replan", "end"],
    }
    for name, fn in nodes.values():
        graph.add_node(name, fn)
    graph.add_conditional_edges(
        START,
        route_intent,
        {"shape": "ActionShapingNode", "reflect": "ReflectionNode"},
    )
    for key, choices in routes.items():
        graph.add_conditional_edges(
            nodes[key][0],
            lambda state: state["route"],
            {k: target_for[k] for k in choices},
        )
    return graph.compile(checkpointer=checkpointer, name="Main Workflow")
