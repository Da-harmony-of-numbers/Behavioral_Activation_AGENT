"""Four isolated, read-only agent graphs with bounded model/tool cycles."""

import hashlib
from contextlib import closing
from copy import deepcopy
from typing import Annotated, Any, TypedDict

from langchain_core.messages import AIMessage, AnyMessage, ToolMessage
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.runtime import Runtime

from ..db import dump
from ..errors import DomainError
from ..store import stable
from .contracts import AgentResult, AgentTask
from .llm import invoke_model, validate_output
from .state import RunContext

AGENT_ROLES = {
    "values_agent": {"values"},
    "review_agent": {"review", "weekly"},
    "planner_agent": {"plan"},
    "companion_agent": {"chat"},
}
AGENT_TOOLS = {
    "values_agent": ("read_profile", "read_conditions"),
    "review_agent": ("read_activity_history", "read_reflections"),
    "planner_agent": ("read_current_plan", "read_recent_activities"),
    "companion_agent": ("read_public_state",),
}


class AgentState(TypedDict, total=False):
    task: dict[str, Any]
    messages: Annotated[list[AnyMessage], add_messages]
    tool_results: dict[str, Any]
    tool_calls: list[dict[str, Any]]
    turn: int
    model_output: dict[str, Any]
    result: dict[str, Any]


def check_snapshot(ctx: RunContext, expected: dict):
    # A read-only connection; no write transaction spans a model call or tool turn.
    with closing(ctx.service.db.connect()) as db:
        ctx.service.store.check_context(
            ctx.session_id,
            {
                "context_revision": expected["input_revision"],
                "safety_epoch": expected["safety_epoch"],
            },
            db,
        )


def scoped_tools(agent_id: str, context: dict) -> dict:
    history = context["history_summary"]
    public_plan = context.get("plan")
    # Construct allowlisted views first; agents never receive the Store or a DB tool.
    views = {
        "read_profile": context.get("profile"),
        "read_conditions": context.get("today_conditions", {}),
        "read_activity_history": {k: v for k, v in history.items() if k != "recent_messages"},
        "read_reflections": history.get("reflections", []),
        "read_current_plan": public_plan,
        "read_recent_activities": history.get("records", []),
        "read_public_state": {
            "plan": public_plan,
            "resting": context["resting"],
            "recent_messages": history.get("recent_messages", []),
        },
    }
    return deepcopy({name: views[name] for name in AGENT_TOOLS[agent_id]})


def make_task(ctx: RunContext, agent_id: str, role: str, data: dict, context: dict) -> dict:
    if role not in AGENT_ROLES[agent_id]:
        raise DomainError("AGENT_ROLE", "요청 역할을 다시 확인해 주세요.", 422)
    tool_data = scoped_tools(agent_id, context)
    records = context["history_summary"].get("records", [])
    refs = [r["event_id"] for r in records] if agent_id in {"review_agent", "planner_agent"} else []
    if context.get("plan") and agent_id != "values_agent":
        p = context["plan"]
        refs.append(f"{p['plan_id']}:v{p['plan_version']}")
    fingerprint = hashlib.sha256(dump({"data": data, "tools": tool_data}).encode()).hexdigest()
    return AgentTask(
        task_id=stable(ctx.request_id, agent_id, role, context["context_revision"], fingerprint),
        operation_id=ctx.request_id,
        agent_id=agent_id,
        task_type=role,
        input_revision=context["context_revision"],
        safety_epoch=context["safety_epoch"],
        source_refs=refs,
        data=deepcopy(data),
        tool_data=tool_data,
    ).model_dump(mode="json")


def result_envelope(task: dict, status: str, output=None, reason=None) -> dict:
    return AgentResult(
        **{
            key: task[key]
            for key in (
                "task_id",
                "operation_id",
                "agent_id",
                "input_revision",
                "safety_epoch",
                "source_refs",
            )
        },
        status=status,
        output=output,
        reason=reason,
    ).model_dump(mode="json")


def build_agent(agent_id: str):
    async def prepare_input(state: AgentState, runtime: Runtime[RunContext]):
        task = AgentTask.model_validate(state["task"]).model_dump(mode="json")
        if task["agent_id"] != agent_id or task["task_type"] not in AGENT_ROLES[agent_id]:
            raise DomainError("AGENT_ROLE", "요청 역할을 다시 확인해 주세요.", 422)
        if set(task["tool_data"]) != set(AGENT_TOOLS[agent_id]):
            raise DomainError("AGENT_TOOLS", "조회 범위를 다시 확인해 주세요.", 422)
        check_snapshot(runtime.context, task)
        update = {"task": task, "tool_results": {}, "tool_calls": [], "turn": 0}
        if agent_id in {"values_agent", "planner_agent"} and not task["data"].get("profile"):
            update["result"] = result_envelope(task, "NEEDS_INPUT", reason="PROFILE_REQUIRED")
        return update

    async def reason(state: AgentState, runtime: Runtime[RunContext]):
        task = state["task"]
        check_snapshot(runtime.context, task)
        data = {
            **task["data"],
            "tool_results": state["tool_results"],
            "tool_messages": [
                {"name": m.name, "content": m.content}
                for m in state.get("messages", [])
                if isinstance(m, ToolMessage)
            ],
        }
        result = await invoke_model(
            runtime.context,
            task["task_type"],
            data,
            tools=list(AGENT_TOOLS[agent_id]),
            task_id=task["task_id"],
            finalize=state["turn"] >= 1,
        )
        check_snapshot(runtime.context, task)
        calls = result.get("tool_calls", [])
        update = {"turn": state["turn"] + 1, "tool_calls": calls}
        if calls:
            update["messages"] = [
                AIMessage(
                    content="", id=f"{task['task_id']}:tools:{state['turn']}", tool_calls=calls
                )
            ]
        else:
            update["model_output"] = result
        return update

    async def read_tools(state: AgentState, runtime: Runtime[RunContext]):
        task = state["task"]
        check_snapshot(runtime.context, task)
        results = deepcopy(state["tool_results"])
        messages = []
        for call in state["tool_calls"]:
            if call["name"] not in AGENT_TOOLS[agent_id] or call.get("args"):
                raise DomainError("AGENT_TOOLS", "허용된 자료만 조회할 수 있어요.", 422)
            value = deepcopy(task["tool_data"][call["name"]])
            results[call["name"]] = value
            messages.append(
                ToolMessage(
                    content=dump(value),
                    name=call["name"],
                    tool_call_id=call["id"],
                    id=f"{task['task_id']}:result:{call['id']}",
                )
            )
        return {"tool_results": results, "messages": messages}

    async def validate_result(state: AgentState, runtime: Runtime[RunContext]):
        task = state["task"]
        check_snapshot(runtime.context, task)
        output = validate_output(task["task_type"], state["model_output"], task["data"])
        return {"result": result_envelope(task, "OK", output)}

    graph = StateGraph(AgentState, context_schema=RunContext)
    for name, fn in {
        "prepare_input": prepare_input,
        "reason": reason,
        "read_tools": read_tools,
        "validate_result": validate_result,
    }.items():

        def traced(node_id, function):
            async def run(state: AgentState, runtime: Runtime[RunContext]):
                runtime.context.service.store.trace(
                    runtime.context.session_id, f"{agent_id}.{node_id}", "전문 역할 실행"
                )
                return await function(state, runtime)

            return run

        graph.add_node(name, traced(name, fn))
    graph.add_edge(START, "prepare_input")
    graph.add_conditional_edges(
        "prepare_input",
        lambda s: "done" if s.get("result") else "reason",
        {"done": END, "reason": "reason"},
    )
    graph.add_conditional_edges(
        "reason",
        lambda s: "tools" if s["tool_calls"] else "validate",
        {"tools": "read_tools", "validate": "validate_result"},
    )
    graph.add_edge("read_tools", "reason")
    graph.add_edge("validate_result", END)
    return graph.compile(name=agent_id)


async def run_agent(ctx, agent_id, role, data, context):
    task = make_task(ctx, agent_id, role, data, context)
    result = await ctx.service.agents[agent_id].ainvoke({"task": task}, context=ctx)
    envelope = AgentResult.model_validate(result["result"]).model_dump(mode="json")
    for key in ("task_id", "operation_id", "agent_id", "input_revision", "safety_epoch"):
        if envelope[key] != task[key]:
            raise DomainError("AGENT_RESULT_MISMATCH", "현재 요청의 결과를 다시 확인해 주세요.")
    check_snapshot(ctx, task)
    return envelope
