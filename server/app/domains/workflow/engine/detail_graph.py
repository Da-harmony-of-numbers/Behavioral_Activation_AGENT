"""Generate a detailed proposal on request. The Main Workflow owns approval and storage."""

from hashlib import sha256
from typing import NotRequired, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from pydantic import ValidationError

from app.core.errors import Conflict
from app.domains.workflow.schemas import GoalRequest

from .allocation import allocate, free_windows, task_order
from .context import Context
from .schemas import Step, StepBuilderInput, StepBuilderOutput


class DetailInput(TypedDict):
    request: dict
    first_only: NotRequired[bool]
    step_edit: NotRequired[dict | None]


class DetailOutput(TypedDict):
    detail_result: dict


class DetailState(DetailInput, DetailOutput, total=False):
    planner_input: dict
    proposal: dict
    issue: str


def detail_guidance(issue):
    return {
        "PROFILE_REQUIRED": "이 과업을 통해 챙기고 싶은 가치를 선택해 주세요.",
        "AVAILABILITY_REQUIRED": "이 과업에 쓸 수 있는 시간대를 선택해 주세요.",
        "CALENDAR_CHANGED": "승인하는 동안 일정이 바뀌었어요. 사용할 시간대를 다시 확인해 주세요.",
        "INSUFFICIENT_TIME": "마감 전에 모든 단계를 넣기 어려워요. 과업을 줄이거나 시간을 더 골라 주세요.",
        "INVALID_STEP_REFERENCES": "단계와 원래 과업을 연결하지 못했어요. 계획할 과업을 다시 확인해 주세요.",
        "TASK_DURATION_CHANGED": "단계별 시간을 합하면 원래 과업 시간과 달라요. 과업 시간을 확인해 주세요.",
        "INVALID_PROPOSAL": "단계를 정리하지 못했어요. 다시 시도하거나 첫 행동만 정할 수 있어요.",
        "PLANNER_TIMEOUT": "단계 제안이 늦어지고 있어요. 다시 시도하거나 첫 행동만 정할 수 있어요.",
    }[issue]


def read_context(state, runtime: Runtime[Context]):
    ctx, raw = runtime.context, state["request"]
    r = GoalRequest.model_validate(raw)
    edit = state.get("step_edit")
    source = edit["source"] if edit else None
    scope = (
        edit["scope"]
        if edit
        else ("first_action" if state.get("first_only") or r.energy == "low" else "full")
    )
    ordered = task_order(r)
    if source:
        tasks = [next(t for t in ordered if t.id == source["task_id"])]
    elif scope == "first_action":
        ready = [t for t in ordered if not t.depends_on]
        tasks = [next((t for t in ready if t.id == r.focus_task_id), ready[0])]
    else:
        tasks = ordered
    busy = ctx.records.busy(ctx.user, r.replaces_plan_id)
    free = free_windows(r.windows, busy)
    deadline = tasks[0].deadline
    longest = max(
        (
            int(((min(w.end, deadline) if deadline else w.end) - w.start).total_seconds() // 60)
            for w in free
        ),
        default=0,
    )
    if longest < 1:
        return {"issue": "INSUFFICIENT_TIME"}
    limit = min(5, longest, tasks[0].minutes)
    if source:
        limit = min(limit, max(1, source["minutes"] // 2))
    data = StepBuilderInput(
        values=r.profile.values,
        goals=r.goals,
        tasks=tasks,
        windows=free,
        mode=r.mode,
        energy=r.energy,
        scope=scope,
        trigger_mode="downscale" if edit else "initial",
        first_minutes_limit=limit,
        source_step=source,
        barrier_note=edit.get("barrier_note") if edit else None,
        completed_occurrences=ctx.records.completed_counts(ctx.user, [t.id for t in tasks]),
    )
    return {"planner_input": data.model_dump(mode="json")}


async def propose_steps(state, runtime: Runtime[Context]):
    if state.get("issue"):
        return {}
    try:
        proposal = await runtime.context.infer(
            "Step Builder Agent",
            "Turn the selected task into observable actions tied to its value. Write a concrete "
            "verb, a matching visible completion criterion and estimated friction (1–5) for each. "
            "The first action must fit first_minutes_limit and friction <= 2. "
            "In full scope preserve each task's total minutes. In first_action scope propose only "
            "one small action even if time remains. For downscale rewrite only source_step as "
            "1–3 smaller actions; in full scope their durations must sum to source_step.minutes. "
            "Use barrier_note only when provided. Preserve the user's original task.",
            state["planner_input"],
            StepBuilderOutput,
        )
    except TimeoutError:
        return {"issue": "PLANNER_TIMEOUT"}
    except ValidationError:
        return {"issue": "INVALID_PROPOSAL"}
    return {"proposal": proposal}


def assemble_steps(state):
    data = state["planner_input"]
    generated = state["proposal"]["steps"]
    first = generated[0]
    if first["minutes"] > data["first_minutes_limit"] or first["friction_score"] > 2:
        raise Conflict("INVALID_PROPOSAL")
    if {s["task_id"] for s in generated} != {t["id"] for t in data["tasks"]}:
        raise Conflict("INVALID_STEP_REFERENCES")
    if data["scope"] == "first_action" and len(generated) != 1:
        raise Conflict("INVALID_PROPOSAL")
    edit = state.get("step_edit")
    if not edit:
        return generated
    source = edit["source"]
    if len(generated) > 3 or first["title"].strip() == source["title"].strip():
        raise Conflict("INVALID_PROPOSAL")
    if edit["scope"] == "full" and sum(s["minutes"] for s in generated) != source["minutes"]:
        raise Conflict("TASK_DURATION_CHANGED")
    replacements = [
        {**s, "id": sha256(f"{edit['draft_id']}:{source['id']}:{i}".encode()).hexdigest()[:24]}
        for i, s in enumerate(generated)
    ]
    steps = []
    for s in edit["steps"]:
        steps.extend(replacements if s["id"] == source["id"] else [s])
    return steps


def validate_allocation(state, runtime: Runtime[Context]):
    issue = state.get("issue")
    if not issue:
        ctx, r = runtime.context, state["request"]
        revision, busy = ctx.records.calendar_snapshot(ctx.user, r.get("replaces_plan_id"))
        data = state["planner_input"]
        scope = data["scope"]
        try:
            actions = assemble_steps(state)
            request = r
            if scope == "first_action":
                original = next(t for t in r["tasks"] if t["id"] == actions[0]["task_id"])
                # Keep the original task in the draft. Allocate only the approved scope.
                request = {
                    **r,
                    "tasks": [{**original, "minutes": actions[0]["minutes"]}],
                    "focus_task_id": None,
                }
            proposal = {"steps": [{k: a[k] for k in Step.model_fields} for a in actions]}
            steps = allocate(request, proposal, busy)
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
            return {
                "detail_result": {
                    "steps": steps,
                    "scope": scope,
                    "calendar_revision": revision,
                    "guidance": guidance,
                }
            }
    return {"detail_result": {"issue": issue, "guidance": detail_guidance(issue)}}


def build_detail_graph():
    graph = StateGraph(
        DetailState, input_schema=DetailInput, output_schema=DetailOutput, context_schema=Context
    )
    graph.add_sequence(
        [
            ("ReadContext", read_context),
            ("StepBuilderAgent", propose_steps),
            ("ValidateAllocation", validate_allocation),
        ]
    )
    graph.add_edge(START, "ReadContext")
    graph.add_edge("ValidateAllocation", END)
    # The parent checkpoints the child result. Re-entry can reuse a cached proposal
    # and always checks the current calendar before returning a draft.
    return graph.compile(name="DetailedPlanSubgraph", checkpointer=False)
