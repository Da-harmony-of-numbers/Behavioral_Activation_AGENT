"""StateGraph implementation of the goal/schedule design, with explicit approvals."""

from __future__ import annotations

import asyncio
import hashlib
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from langgraph.types import Command, interrupt
from pydantic import ValidationError

from .models import Decision, GoalRequest, Insight, Proposal, Topics, Window, WorkflowState
from .providers import RoleProvider
from .store import Conflict, SQLiteStore, encode


@dataclass
class Context:
    user: str
    thread: str
    store: SQLiteStore
    roles: RoleProvider
    safety_check: Callable[[dict], bool]
    max_rounds: int = 4

    async def infer(self, role, task, data, schema):
        key = hashlib.sha256(
            encode([self.user, self.thread, role, task, data]).encode()
        ).hexdigest()
        cached = self.store.cache(key)
        if cached is not None:
            return schema.model_validate(cached).model_dump(mode="json")
        for attempt in range(2):
            try:
                result = await asyncio.wait_for(self.roles.generate(role, task, data, schema), 35)
                result = schema.model_validate(result).model_dump(mode="json")
                return self.store.cache(key, result)
            except (TimeoutError, ValidationError):
                if attempt:
                    raise


class PreparationState(TypedDict, total=False):
    request: dict
    history: list
    director: dict
    analysis: dict
    merged: dict


def build_preparation():
    async def director(state, runtime: Runtime[Context]):
        r = state["request"]
        return {
            "director": await runtime.context.infer(
                "Director Agent", "goals", {"profile": r["profile"], "goals": r["goals"]}, Insight
            )
        }

    async def analysis(state, runtime: Runtime[Context]):
        return {
            "analysis": await runtime.context.infer(
                "Analysis Agent",
                "history",
                {"history": state["history"], "mode": state["request"]["mode"]},
                Insight,
            )
        }

    def merge(state):
        return {"merged": {"director": state["director"], "analysis": state["analysis"]}}

    g = StateGraph(PreparationState, context_schema=Context)
    g.add_node("DirectorAgent", director)
    g.add_node("AnalysisAgent", analysis)
    g.add_node("MergeContext", merge)
    g.add_edge(START, "DirectorAgent")
    g.add_edge(START, "AnalysisAgent")
    g.add_edge(["DirectorAgent", "AnalysisAgent"], "MergeContext")
    g.add_edge("MergeContext", END)
    return g.compile()


def changes(request, patch):
    allowed = {"profile", "goals", "tasks", "windows", "mode", "calendar_known", "replaces_plan_id"}
    if set(patch) - allowed:
        raise Conflict("INVALID_CHANGE_FIELDS")
    return GoalRequest.model_validate({**request, **patch}).model_dump(mode="json")


def allocate(request, proposal, busy):
    """Code controls dependencies, deadlines and non-overlapping time slots."""
    r = GoalRequest.model_validate(request)
    p = Proposal.model_validate(proposal)
    tasks = {t.id: t for t in r.tasks}
    ids = [s.id for s in p.steps]
    if len(ids) != len(set(ids)) or {s.task_id for s in p.steps} != set(tasks):
        raise Conflict("INVALID_STEP_REFERENCES")
    for task in tasks.values():
        if sum(s.minutes for s in p.steps if s.task_id == task.id) != task.minutes:
            raise Conflict("TASK_DURATION_CHANGED")
    ordered, done = [], set()
    while len(done) < len(tasks):
        ready = [t for t in tasks.values() if t.id not in done and set(t.depends_on) <= done]
        far_future = datetime.max.replace(tzinfo=UTC)
        if r.mode == "rush":
            ready.sort(key=lambda t: (t.deadline or far_future, -t.importance, t.id))
        else:
            ready.sort(key=lambda t: (-t.importance, t.deadline or far_future, t.id))
        chosen = ready[0]
        ordered.extend(s for s in p.steps if s.task_id == chosen.id)
        done.add(chosen.id)
    free = sorted(r.windows, key=lambda w: w.start)
    for blocked in sorted(busy, key=lambda b: b.start):
        parts = []
        for w in free:
            if blocked.end <= w.start or blocked.start >= w.end:
                parts.append(w)
            else:
                if w.start < blocked.start:
                    parts.append(Window(start=w.start, end=blocked.start))
                if blocked.end < w.end:
                    parts.append(Window(start=blocked.end, end=w.end))
        free = parts
    result, cursor = [], None
    for step in ordered:
        task = tasks[step.task_id]
        chosen = None
        for w in free:
            start = max(w.start, cursor) if cursor else w.start
            end = start + timedelta(minutes=step.minutes)
            if end <= w.end and (task.deadline is None or end <= task.deadline):
                chosen = (start, end)
                break
        if chosen is None:
            raise Conflict("INSUFFICIENT_TIME")
        cursor = chosen[1]
        result.append(
            {**step.model_dump(), "start": chosen[0].isoformat(), "end": chosen[1].isoformat()}
        )
    for task in tasks:
        group = [s for s in result if s["task_id"] == task]
        total, spent = sum(range(1, len(group) + 1)), 0
        for i, step in enumerate(group, 1):
            step["points"] = 80 - spent if i == len(group) else 80 * i // total
            spent += step["points"]
    return result


def build_graph(checkpointer):
    preparation = build_preparation()

    async def safety(state, runtime: Runtime[Context]):
        ctx = runtime.context
        if (
            state["request"]["intent"] == "SUPPORT"
            or ctx.safety_check(state["request"])
            or ctx.store.supported(ctx.user)
        ):
            ctx.store.enter_support(ctx.user)
            return {"route": "end", "result": {"status": "SUPPORT"}}
        return {"route": "continue"}

    def router(state):
        return {
            "route": {"PLAN": "plan", "REVIEW": "review", "CHAT": "chat"}[
                state["request"]["intent"]
            ]
        }

    def values(state, runtime: Runtime[Context]):
        ctx = runtime.context
        if state.get("rounds", 0) >= ctx.max_rounds:
            return {"route": "finish", "result": {"status": "DEFERRED", "reason": "REVISION_LIMIT"}}
        if not state["request"]["profile"]["values"]:
            return {"route": "clarify", "issue": "PROFILE_REQUIRED"}
        ctx.store.save_profile(ctx.user, state["request"]["profile"])
        return {"route": "schedule", "issue": None}

    def schedule(state, runtime: Runtime[Context]):
        r, ctx = state["request"], runtime.context
        if not r["calendar_known"]:
            return {"route": "clarify", "issue": "CALENDAR_UNKNOWN"}
        if not r["windows"]:
            return {"route": "clarify", "issue": "AVAILABILITY_REQUIRED"}
        revision, _ = ctx.store.calendar_snapshot(ctx.user, r.get("replaces_plan_id"))
        completed = {t["id"] for t in r["tasks"] if ctx.store.done(ctx.user, t)}
        tasks = [
            {**t, "depends_on": [d for d in t["depends_on"] if d not in completed]}
            for t in r["tasks"]
            if t["id"] not in completed
        ]
        return {
            "route": "plan" if tasks else "topic",
            "request": {**r, "tasks": tasks},
            "calendar_revision": revision,
        }

    async def topics(state, runtime: Runtime[Context]):
        r = state["request"]
        result = await runtime.context.infer(
            "Act-Planner Agent", "topics", {"profile": r["profile"], "goals": r["goals"]}, Topics
        )
        return {"topics": result["items"]}

    def topic_choice(state):
        d = Decision.model_validate(
            interrupt(
                {"kind": "topic_choice", "topics": state["topics"], "actions": ["select", "defer"]}
            )
        )
        if d.action == "defer":
            return {"route": "finish", "result": {"status": "DEFERRED"}}
        if d.action != "select":
            raise Conflict("INVALID_TOPIC_DECISION")
        topic = next((t for t in state["topics"] if t["id"] == d.topic_id), None)
        if topic is None:
            raise Conflict("UNKNOWN_TOPIC")
        task = {
            "id": "topic:"
            + hashlib.sha256(
                encode([state["request"]["request_id"], topic["id"]]).encode()
            ).hexdigest()[:24],
            "title": topic["title"],
            "minutes": topic["minutes"],
        }
        return {"route": "plan", "request": changes(state["request"], {"tasks": [task]})}

    async def planner(state, runtime: Runtime[Context]):
        ctx, r = runtime.context, state["request"]
        if state.get("rounds", 0) >= ctx.max_rounds:
            return {"route": "finish", "result": {"status": "DEFERRED", "reason": "REVISION_LIMIT"}}
        prepared = await preparation.ainvoke(
            {"request": r, "history": ctx.store.history(ctx.user)}, context=ctx
        )
        proposal = await ctx.infer(
            "Act-Planner Agent",
            "plan",
            {"tasks": r["tasks"], "mode": r["mode"], **prepared["merged"]},
            Proposal,
        )
        return {
            "draft": proposal,
            "version": state.get("version", 0) + 1,
            "rounds": state.get("rounds", 0) + 1,
            "role_results": prepared["merged"],
            "decision": None,
            "route": "validate",
        }

    def validate(state, runtime: Runtime[Context]):
        ctx, r = runtime.context, state["request"]
        revision, busy = ctx.store.calendar_snapshot(ctx.user, r.get("replaces_plan_id"))
        try:
            steps = allocate(r, state["draft"], busy)
        except (Conflict, ValidationError) as e:
            return {"route": "clarify", "issue": str(e)}
        draft = ctx.store.draft(
            ctx.user,
            ctx.thread,
            state["version"],
            {
                "steps": steps,
                "tasks": r["tasks"],
                "calendar_revision": revision,
                "replaces_plan_id": r.get("replaces_plan_id"),
            },
        )
        return {"draft": draft, "calendar_revision": revision, "route": "confirm"}

    async def clarify(state, runtime: Runtime[Context]):
        if state.get("rounds", 0) >= runtime.context.max_rounds:
            return {
                "route": "finish",
                "result": {"status": "DEFERRED", "reason": state.get("issue")},
            }
        guidance = await runtime.context.infer(
            "Counselor Agent", "clarification", {"issue": state.get("issue")}, Insight
        )
        d = Decision.model_validate(
            interrupt(
                {
                    "kind": "conditions",
                    "reason": state.get("issue"),
                    "guidance": guidance["summary"],
                    "actions": ["update", "defer"],
                }
            )
        )
        if d.action == "defer":
            return {"route": "finish", "result": {"status": "DEFERRED"}}
        if d.action != "update" or not d.changes:
            raise Conflict("CONDITION_CHANGE_REQUIRED")
        return {
            "route": "prepare",
            "request": changes(state["request"], d.changes),
            "decision": None,
            "rounds": state.get("rounds", 0) + 1,
        }

    def confirm(state, runtime: Runtime[Context]):
        ctx, draft = runtime.context, state["draft"]
        d = Decision.model_validate(
            interrupt(
                {
                    "kind": "plan_approval",
                    "draft": draft,
                    "actions": ["approve", "revise", "cancel"],
                }
            )
        )
        if d.draft_id != draft["id"] or d.version != draft["version"]:
            raise Conflict("STALE_PLAN")
        if ctx.store.supported(ctx.user):
            raise Conflict("SUPPORT_HOLD")
        if d.action == "cancel":
            return {"route": "finish", "result": {"status": "CANCELLED"}}
        if d.action == "revise":
            if not d.changes:
                raise Conflict("REVISION_CHANGE_REQUIRED")
            if set(d.changes) - {"tasks", "windows", "mode", "replaces_plan_id"}:
                raise Conflict("INVALID_REVISION_FIELDS")
            return {
                "route": "plan",
                "request": changes(state["request"], d.changes),
                "decision": None,
            }
        if d.action != "approve":
            raise Conflict("INVALID_APPROVAL")
        return {"route": "commit", "decision": d.model_dump()}

    def commit(state, runtime: Runtime[Context]):
        ctx = runtime.context
        try:
            draft = ctx.store.commit(ctx.user, ctx.thread, state["draft"])
        except Conflict as e:
            if str(e) == "CALENDAR_CHANGED":
                return {"route": "clarify", "issue": "CALENDAR_CHANGED", "decision": None}
            raise
        return {"route": "finish", "result": {"status": "CONFIRMED", "plan": draft}}

    async def review(state, runtime: Runtime[Context]):
        ctx = runtime.context
        result = await ctx.infer(
            "Analysis Agent",
            "review",
            {"history": ctx.store.history(ctx.user), "experience": state["request"]["message"]},
            Insight,
        )
        d = Decision.model_validate(
            interrupt({"kind": "review", "review": result, "actions": ["replan", "record", "rest"]})
        )
        if d.action == "replan":
            return {"route": "prepare", "request": changes(state["request"], d.changes)}
        if d.action not in {"record", "rest"}:
            raise Conflict("INVALID_REVIEW_DECISION")
        ctx.store.record_review(ctx.user, ctx.thread, state["request"]["message"], result, d.action)
        return {
            "route": "finish",
            "result": {"status": "RESTING" if d.action == "rest" else "REVIEWED", "review": result},
        }

    async def conversation(state, runtime: Runtime[Context]):
        r, ctx = state["request"], runtime.context
        reply = await ctx.infer(
            "Counselor Agent",
            "conversation",
            {"message": r["message"], "profile": r["profile"]},
            Insight,
        )
        return {"result": {"status": "REPLIED", "reply": reply["summary"]}}

    def response(state, runtime: Runtime[Context]):
        return (
            {"result": {"status": "SUPPORT"}}
            if runtime.context.store.supported(runtime.context.user)
            else {"result": state["result"]}
        )

    g = StateGraph(WorkflowState, context_schema=Context)
    functions = {
        "SafetyGuardNode": safety,
        "StageRouterNode": router,
        "ValuesAndGoalsNode": values,
        "ScheduleContextNode": schedule,
        "TopicProposalNode": topics,
        "TopicConfirmationNode": topic_choice,
        "ActivityPlannerNode": planner,
        "ScheduleValidationNode": validate,
        "ConstraintClarificationNode": clarify,
        "UserConfirmationNode": confirm,
        "ExecutionSupportNode": commit,
        "ReviewAndAdjustNode": review,
        "ConversationNode": conversation,
        "ResponseNode": response,
    }
    for name, function in functions.items():
        g.add_node(name, function)
    g.add_edge(START, "SafetyGuardNode")
    routes = {
        "SafetyGuardNode": {"end": END, "continue": "StageRouterNode"},
        "StageRouterNode": {
            "plan": "ValuesAndGoalsNode",
            "review": "ReviewAndAdjustNode",
            "chat": "ConversationNode",
        },
        "ValuesAndGoalsNode": {
            "schedule": "ScheduleContextNode",
            "clarify": "ConstraintClarificationNode",
            "finish": "ResponseNode",
        },
        "ScheduleContextNode": {
            "plan": "ActivityPlannerNode",
            "topic": "TopicProposalNode",
            "clarify": "ConstraintClarificationNode",
        },
        "TopicConfirmationNode": {"plan": "ActivityPlannerNode", "finish": "ResponseNode"},
        "ActivityPlannerNode": {"validate": "ScheduleValidationNode", "finish": "ResponseNode"},
        "ScheduleValidationNode": {
            "confirm": "UserConfirmationNode",
            "clarify": "ConstraintClarificationNode",
        },
        "ConstraintClarificationNode": {"prepare": "ValuesAndGoalsNode", "finish": "ResponseNode"},
        "UserConfirmationNode": {
            "commit": "ExecutionSupportNode",
            "plan": "ActivityPlannerNode",
            "finish": "ResponseNode",
        },
        "ExecutionSupportNode": {
            "finish": "ResponseNode",
            "clarify": "ConstraintClarificationNode",
        },
        "ReviewAndAdjustNode": {"prepare": "ValuesAndGoalsNode", "finish": "ResponseNode"},
    }
    for name, mapping in routes.items():
        g.add_conditional_edges(name, lambda s: s["route"], mapping)
    g.add_edge("TopicProposalNode", "TopicConfirmationNode")
    g.add_edge("ConversationNode", "ResponseNode")
    g.add_edge("ResponseNode", END)
    return g.compile(checkpointer=checkpointer)


class GoalWorkflow:
    def __init__(self, store, checkpointer, roles, *, safety_check, graph_factory=build_graph):
        self.store, self.roles, self.safety_check = store, roles, safety_check
        self.graph = graph_factory(checkpointer)
        self.locks = defaultdict(asyncio.Lock)

    def config(self, thread):
        return {"configurable": {"thread_id": thread}, "recursion_limit": 80}

    def context(self, user, thread):
        return Context(user, thread, self.store, self.roles, self.safety_check)

    async def start(self, user, request):
        r = GoalRequest.model_validate(request).model_dump(mode="json")
        thread = hashlib.sha256(encode([user, r["request_id"]]).encode()).hexdigest()
        async with self.locks[thread]:
            self.store.claim(user, thread, r)
            snapshot = await self.graph.aget_state(self.config(thread))
            if snapshot.values:
                if any(t.interrupts for t in snapshot.tasks) or not snapshot.next:
                    return await self.view(user, thread)
                await self.graph.ainvoke(
                    None, self.config(thread), context=self.context(user, thread)
                )
            else:
                await self.graph.ainvoke(
                    {"request": r, "version": 0, "rounds": 0, "decision": None},
                    self.config(thread),
                    context=self.context(user, thread),
                )
            return await self.view(user, thread)

    async def resume(self, user, thread, decision):
        self.store.own(user, thread)
        d = Decision.model_validate(decision).model_dump(mode="json")
        async with self.locks[thread]:
            if self.safety_check(d):
                self.store.enter_support(user)
            if self.store.supported(user):
                return await self.view(user, thread)
            snapshot = await self.graph.aget_state(self.config(thread))
            if not any(t.interrupts for t in snapshot.tasks) and not snapshot.next:
                raise Conflict("NO_PENDING_DECISION")
            await self.graph.ainvoke(
                Command(resume=d) if any(t.interrupts for t in snapshot.tasks) else None,
                self.config(thread),
                context=self.context(user, thread),
            )
            return await self.view(user, thread)

    async def view(self, user, thread):
        self.store.own(user, thread)
        if self.store.supported(user):
            return {
                "thread_id": thread,
                "status": "SUPPORT",
                "interrupts": [],
                "result": {"status": "SUPPORT"},
            }
        snapshot = await self.graph.aget_state(self.config(thread))
        waiting = [{**i.value, "interrupt_id": i.id} for t in snapshot.tasks for i in t.interrupts]
        return {
            "thread_id": thread,
            "status": "WAITING"
            if waiting
            else snapshot.values.get("result", {}).get("status", "RUNNING"),
            "interrupts": waiting,
            "result": snapshot.values.get("result"),
        }
