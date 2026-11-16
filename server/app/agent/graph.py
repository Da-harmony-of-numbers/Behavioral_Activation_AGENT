"""Eight stable parent nodes delegate inference to four private agent graphs."""

from copy import deepcopy

from langchain_core.messages import AIMessage
from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from langgraph.types import interrupt

from ..db import dump, now
from ..errors import DomainError
from .orchestration import review_data
from .safety import safety_reason
from .state import GraphState, RunContext
from .subgraphs import run_agent


async def safety_guard(state: GraphState, runtime: Runtime[RunContext]):
    ctx = runtime.context
    latest = ctx.service.store.context(ctx.session_id)
    reason = safety_reason(ctx.payload)
    if ctx.intent == "SUPPORT_RESUME" and not reason:
        ctx.service.store.resume_support(ctx)
        latest = ctx.service.store.context(ctx.session_id)
    hold = latest["support_hold"] or bool(reason)
    if hold:
        ctx.service.enter_support(ctx.session_id, reason or "외부 지원 확인을 우선합니다.")
        latest = ctx.service.store.context(ctx.session_id)
    return {
        "safety": {
            "action": "HOLD" if hold else "PASS",
            "reason": reason,
            "checked_epoch": latest["safety_epoch"],
        },
        "context": latest,
        "next_action": "SUPPORT" if hold else "KEEP",
    }


async def stage_router(state: GraphState, runtime: Runtime[RunContext]):
    intent = runtime.context.intent
    context = state["context"]
    route = "keep"
    if intent == "DAILY":
        p = context["plan"]
        if context["resting"]:
            route = "keep"
        elif not context["profile"]:
            route = "values"
        elif p and p["status"] in {"DRAFT", "CONFIRMED"}:
            route = "keep"
        elif (
            p
            and p["status"] in {"COMPLETED", "PARTIAL", "NOT_COMPLETED"}
            and runtime.context.payload.get("action") != "next"
        ):
            route = "keep"
        else:
            route = "plan"
    elif intent == "INTAKE":
        route = "values"
    elif intent in {
        "ADJUST",
        "REVIEW",
        "WEEKLY_SUMMARY",
        "WEEKLY_ACTION",
        "CHAT",
        "SUPPORT_RESUME",
    }:
        route = "review"
    elif intent == "RECOVER_DRAFT":
        route = "confirm"
    elif (
        intent == "RETURN"
        and context["profile"]
        and not (context["plan"] and context["plan"]["status"] in {"DRAFT", "CONFIRMED"})
    ):
        route = "plan"
    return {"route": route}


async def values_and_goals(state: GraphState, runtime: Runtime[RunContext]):
    if not state["context"]["profile"]:
        return {
            "next_action": "KEEP",
            "response_message": "중요하게 여기는 것부터 하나 골라볼까요?",
        }
    profile = {**state["context"]["profile"], **state["context"].get("today_conditions", {})}
    result = await run_agent(
        runtime.context, "values_agent", "values", {"profile": profile}, state["context"]
    )
    return {
        "value_summary": result["output"],
        "next_action": "PLAN",
        "agent_results": {**state.get("agent_results", {}), "values_agent": result},
    }


async def activity_planner(state: GraphState, runtime: Runtime[RunContext]):
    ctx = runtime.context
    profile = state["context"]["profile"]
    if not profile:
        raise DomainError("PROFILE_REQUIRED", "먼저 오늘의 여건을 알려주세요.", 422)
    profile = {**profile, **state["context"].get("today_conditions", {})}
    current = state["context"]["plan"]
    if ctx.payload.get("plan_id") and ctx.intent in {"ADJUST", "REVIEW"}:
        current = ctx.service.store.plan(ctx.session_id, ctx.payload["plan_id"])
    if ctx.payload.get("scope") == "day":
        current = None
        if ctx.payload.get("choice") == "SCALE_DOWN":
            profile = {**profile, "available_minutes": min(2, profile["available_minutes"])}
    decision = state.get("decision")
    choice = (
        decision.get("adjustment")
        if decision
        else ctx.payload.get("choice", ctx.payload.get("action"))
    )
    if choice is None and state.get("review"):
        choice = state["review"]["adjustment"]
    index = decision.get("alternative_index") if decision else None
    proposal = None
    agent_results = state.get("agent_results", {})
    if current and (index is not None or choice in {"MAINTAIN", "SCALE_DOWN"}):
        primary = {
            k: current[k]
            for k in (
                "title",
                "description",
                "duration_minutes",
                "place",
                "burden",
                "value",
                "rationale",
            )
        }
        alternatives = deepcopy(current["alternatives"])
        if index is not None:
            if index >= len(alternatives):
                raise DomainError("INVALID_ALTERNATIVE", "현재 대안을 다시 확인해 주세요.", 422)
            primary, alternatives[index] = alternatives[index], primary
        elif choice == "SCALE_DOWN":
            primary["duration_minutes"] = max(1, primary["duration_minutes"] // 2)
            primary["description"] = "첫 동작 한 번만 해봐도 괜찮아요."
            primary["burden"] = max(1, primary["burden"] - 1)
        proposal = {"primary": primary, "alternatives": alternatives}
    if proposal is None:
        preparation = await ctx.service.preparation.ainvoke(
            {"context": state["context"], "profile": profile, "seed_results": agent_results},
            context=ctx,
        )
        agent_results = preparation["merged"]
        target_context = {**state["context"], "plan": current}
        result = await run_agent(
            ctx,
            "planner_agent",
            "plan",
            {
                "profile": profile,
                "history_summary": review_data(state["context"])["history_summary"],
                "values_result": agent_results["values_agent"]["output"],
                "review_result": agent_results["review_agent"]["output"],
                "barrier": ctx.payload.get("barrier", ""),
                "previous_title": current["title"] if current else None,
                "adjustment": choice,
            },
            target_context,
        )
        proposal = result["output"]
        agent_results = {**agent_results, "planner_agent": result}
    ref = ctx.service.store.save_draft(ctx, state["context"], proposal, decision)
    return {
        "proposal": proposal,
        "agent_results": agent_results,
        "draft_ref": ref,
        "context": ctx.service.store.context(ctx.session_id),
        "decision": None,
        "next_action": "CONFIRM",
        "response_message": "이 활동으로 정할까요?",
    }


async def review_and_adjust(state: GraphState, runtime: Runtime[RunContext]):
    ctx = runtime.context
    if ctx.intent in {"CHAT", "SUPPORT_RESUME"}:
        agent_result = await run_agent(
            ctx,
            "companion_agent",
            "chat",
            {
                "message": ctx.payload["message"],
                "profile": state["context"]["profile"],
                "recent_messages": state["context"]["history_summary"]["recent_messages"],
            },
            state["context"],
        )
        reply = agent_result["output"]
        with ctx.service.db.tx() as db:
            ctx.service.store.check_context(ctx.session_id, state["context"], db)
            for role, content in [
                ("user", ctx.payload["message"]),
                ("assistant", reply["content"]),
            ]:
                from ..store import stable

                db.execute(
                    "INSERT OR IGNORE INTO conversations VALUES (?,?,?,?,?)",
                    (stable(ctx.request_id, role), ctx.session_id, role, content, now()),
                )
            if reply["offer_adjustment"] and state["context"]["plan"]:
                db.execute(
                    "UPDATE preferences SET barrier_plan_id=? WHERE session_id=?",
                    (state["context"]["plan"]["plan_id"], ctx.session_id),
                )
        return {
            "conversation_reply": reply["content"],
            "agent_results": {"companion_agent": agent_result},
            "messages": [AIMessage(content=reply["content"], id=ctx.request_id + ":assistant")],
            "response_message": reply["content"],
            "next_action": "KEEP",
        }
    if ctx.intent == "WEEKLY_SUMMARY":
        agent_result = await run_agent(
            ctx, "review_agent", "weekly", review_data(state["context"]), state["context"]
        )
        result = agent_result["output"]
        with ctx.service.db.tx() as db:
            ctx.service.store.check_context(ctx.session_id, state["context"], db)
            db.execute(
                "UPDATE sessions SET weekly_json=? WHERE session_id=?",
                (dump(result), ctx.session_id),
            )
        return {
            "weekly": result,
            "agent_results": {"review_agent": agent_result},
            "next_action": "KEEP",
            "response_message": "이번 주에 남긴 경험을 함께 살펴볼까요?",
        }
    if ctx.intent == "ADJUST" and ctx.payload["choice"] == "REST":
        ctx.service.pause(ctx)
        return {
            "next_action": "KEEP",
            "context": ctx.service.store.context(ctx.session_id),
            "response_message": "오늘은 쉬어가도 괜찮아요. 남겨둔 성장은 그대로예요.",
        }
    if ctx.intent == "REVIEW":
        target_context = {
            **state["context"],
            "plan": ctx.service.store.require_plan(ctx.session_id, ctx.payload),
        }
        agent_result = await run_agent(
            ctx,
            "review_agent",
            "review",
            review_data(target_context, barrier=ctx.payload.get("experience", "")),
            target_context,
        )
        result = agent_result["output"]
        with ctx.service.db.tx() as db:
            ctx.service.store.check_context(ctx.session_id, state["context"], db)
            db.execute(
                "UPDATE plans SET review_json=? WHERE plan_id=? AND session_id=?",
                (dump(result), ctx.payload["plan_id"], ctx.session_id),
            )
        return {
            "review": result,
            "agent_results": {"review_agent": agent_result},
            "next_action": "PLAN" if ctx.payload.get("create_next_plan") else "KEEP",
            "response_message": result["summary"],
        }
    if ctx.intent == "ADJUST" and not state["context"]["profile"]:
        return {
            "next_action": "KEEP",
            "response_message": "쉬어가도 괜찮아요. 활동을 고르고 싶다면 중요한 것부터 하나 알려주세요.",
        }
    # An explicit adjustment is already a decision; no model is needed to reinterpret it.
    return {"next_action": "PLAN"}


async def user_confirmation(state: GraphState, runtime: Runtime[RunContext]):
    ctx = runtime.context
    ref = state.get("draft_ref") or {
        k: state["context"]["plan"][k] for k in ("plan_id", "plan_version")
    }
    payload = {
        "kind": "plan_confirmation",
        **ref,
        "allowed_decisions": ["approve", "revise", "cancel"],
    }
    decision = interrupt(payload)
    # This code runs only after resuming; the latest DB, not the old checkpoint, grants authority.
    p = ctx.service.store.require_plan(ctx.session_id, decision, statuses={"DRAFT"})
    latest = ctx.service.store.context(ctx.session_id)
    if latest["support_hold"]:
        raise DomainError("SUPPORT_HOLD", "지원 화면에서 안전 상태를 먼저 확인해 주세요.")
    if p["plan_id"] != ref["plan_id"] or p["plan_version"] != ref["plan_version"]:
        raise DomainError("STALE_PLAN", "화면에 표시된 현재 초안을 다시 확인해 주세요.")
    if decision["decision"] not in payload["allowed_decisions"]:
        raise DomainError("INVALID_DECISION", "선택 항목을 확인해 주세요.", 422)
    return {
        "decision": decision,
        "context": latest,
        "request": {**state["request"], "operation_id": ctx.request_id, "payload": ctx.payload},
        "next_action": {"approve": "EXECUTE", "revise": "PLAN", "cancel": "CANCEL"}[
            decision["decision"]
        ],
        "response_message": "다음에 다시 골라도 괜찮아요."
        if decision["decision"] == "cancel"
        else "",
    }


async def execution_support(state: GraphState, runtime: Runtime[RunContext]):
    ctx = runtime.context
    ctx.service.store.confirm(ctx, state["context"], state["decision"])
    return {
        "context": ctx.service.store.context(ctx.session_id),
        "response_message": "정한 활동을 시작해 볼까요? 마치면 한 번 눌러 알려주세요.",
        "committed_operation_ids": ["approve:" + ctx.request_id],
    }


async def emit(state: GraphState, runtime: Runtime[RunContext]):
    ctx = runtime.context
    ctx.service.store.finish(
        ctx, state.get("response_message", ""), state.get("decision"), state["context"]
    )
    return {
        "committed_operation_ids": [
            *state.get("committed_operation_ids", []),
            "finish:" + ctx.request_id,
        ]
    }


NODES = {
    "SafetyGuardNode": safety_guard,
    "StageRouterNode": stage_router,
    "ValuesAndGoalsNode": values_and_goals,
    "ActivityPlannerNode": activity_planner,
    "ReviewAndAdjustNode": review_and_adjust,
    "UserConfirmationNode": user_confirmation,
    "ExecutionSupportNode": execution_support,
    "E": emit,
}


def build_graph(checkpointer):
    builder = StateGraph(GraphState, context_schema=RunContext)
    for name, fn in NODES.items():

        def wrap(node_id, function):
            async def run(state: GraphState, runtime: Runtime[RunContext]):
                runtime.context.service.store.trace(
                    runtime.context.session_id, node_id, "노드 실행"
                )
                return await function(state, runtime)

            return run

        builder.add_node(name, wrap(name, fn))
    for a, b in [
        (START, "SafetyGuardNode"),
        ("ActivityPlannerNode", "UserConfirmationNode"),
        ("ExecutionSupportNode", "E"),
        ("E", END),
    ]:
        builder.add_edge(a, b)
    builder.add_conditional_edges(
        "SafetyGuardNode",
        lambda s: "support" if s["safety"]["action"] == "HOLD" else "route",
        {"support": END, "route": "StageRouterNode"},
    )
    builder.add_conditional_edges(
        "StageRouterNode",
        lambda s: s["route"],
        {
            "values": "ValuesAndGoalsNode",
            "review": "ReviewAndAdjustNode",
            "plan": "ActivityPlannerNode",
            "confirm": "UserConfirmationNode",
            "keep": "E",
        },
    )
    builder.add_conditional_edges(
        "ValuesAndGoalsNode",
        lambda s: "plan" if s["next_action"] == "PLAN" else "keep",
        {"plan": "ActivityPlannerNode", "keep": "E"},
    )
    builder.add_conditional_edges(
        "ReviewAndAdjustNode",
        lambda s: "plan" if s["next_action"] == "PLAN" else "keep",
        {"plan": "ActivityPlannerNode", "keep": "E"},
    )
    builder.add_conditional_edges(
        "UserConfirmationNode",
        lambda s: s["decision"]["decision"],
        {"approve": "ExecutionSupportNode", "revise": "ActivityPlannerNode", "cancel": "E"},
    )
    return builder.compile(checkpointer=checkpointer)
