"""Fixed fan-out/fan-in for independent value and experience preparation."""

from copy import deepcopy
from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime

from ..errors import DomainError
from .state import RunContext
from .subgraphs import check_snapshot, make_task, result_envelope, run_agent


class PreparationState(TypedDict, total=False):
    context: dict[str, Any]
    profile: dict[str, Any]
    seed_results: dict[str, Any]
    values_result: dict[str, Any]
    review_result: dict[str, Any]
    merged: dict[str, Any]


def current_result(ctx, context, result):
    return bool(
        result
        and result["status"] == "OK"
        and result["operation_id"] == ctx.request_id
        and result["input_revision"] == context["context_revision"]
        and result["safety_epoch"] == context["safety_epoch"]
    )


def check_context(ctx, context):
    check_snapshot(
        ctx,
        {
            "input_revision": context["context_revision"],
            "safety_epoch": context["safety_epoch"],
        },
    )


def review_data(context, *, barrier=""):
    return {
        "history_summary": {
            k: v for k, v in context["history_summary"].items() if k != "recent_messages"
        },
        "plan": context.get("plan"),
        "barrier": barrier,
    }


def build_preparation():
    async def prepare_context(state: PreparationState, runtime: Runtime[RunContext]):
        check_context(runtime.context, state["context"])
        return {"context": deepcopy(state["context"]), "profile": deepcopy(state["profile"])}

    async def values_task(state: PreparationState, runtime: Runtime[RunContext]):
        ctx = runtime.context
        previous = state.get("seed_results", {}).get("values_agent")
        if current_result(ctx, state["context"], previous):
            return {"values_result": previous}
        return {
            "values_result": await run_agent(
                ctx, "values_agent", "values", {"profile": state["profile"]}, state["context"]
            )
        }

    async def review_task(state: PreparationState, runtime: Runtime[RunContext]):
        ctx = runtime.context
        previous = state.get("seed_results", {}).get("review_agent")
        if current_result(ctx, state["context"], previous):
            return {"review_result": previous}
        data = review_data(state["context"], barrier=ctx.payload.get("barrier", ""))
        if state["context"]["history_summary"]["count"] == 0:
            task = make_task(ctx, "review_agent", "review", data, state["context"])
            return {"review_result": result_envelope(task, "SKIPPED", reason="NO_ACTIVITY_HISTORY")}
        return {
            "review_result": await run_agent(ctx, "review_agent", "review", data, state["context"])
        }

    async def merge_context(state: PreparationState, runtime: Runtime[RunContext]):
        check_context(runtime.context, state["context"])
        if state["values_result"]["status"] != "OK":
            raise DomainError("PROFILE_REQUIRED", "먼저 오늘의 여건을 알려주세요.", 422)
        if state["review_result"]["status"] not in {"OK", "SKIPPED"}:
            raise DomainError("AGENT_INPUT_REQUIRED", "경험을 확인한 뒤 다시 제안할게요.", 422)
        return {
            "merged": {
                "values_agent": state["values_result"],
                "review_agent": state["review_result"],
            }
        }

    builder = StateGraph(PreparationState, context_schema=RunContext)
    for name, fn in {
        "prepare_context": prepare_context,
        "values_task": values_task,
        "review_task": review_task,
        "merge_context": merge_context,
    }.items():

        def traced(node_id, function):
            async def run(state: PreparationState, runtime: Runtime[RunContext]):
                runtime.context.service.store.trace(
                    runtime.context.session_id, f"preparation.{node_id}", "계획 정보 준비"
                )
                return await function(state, runtime)

            return run

        builder.add_node(name, traced(name, fn))
    builder.add_edge(START, "prepare_context")
    builder.add_edge("prepare_context", "values_task")
    builder.add_edge("prepare_context", "review_task")
    builder.add_edge(["values_task", "review_task"], "merge_context")
    builder.add_edge("merge_context", END)
    return builder.compile(name="plan_preparation")
