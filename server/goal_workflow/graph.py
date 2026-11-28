"""Shared planning context and deterministic allocation for Main Workflow and PLAN."""

from __future__ import annotations

import asyncio
import hashlib
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from langgraph.types import Command
from pydantic import ValidationError

from .models import Decision, GoalRequest, Proposal, Window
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


def task_order(r):
    tasks = {t.id: t for t in r.tasks}
    ordered, done = [], set()
    while len(done) < len(tasks):
        ready = [t for t in tasks.values() if t.id not in done and set(t.depends_on) <= done]
        far_future = datetime.max.replace(tzinfo=UTC)
        if r.mode == "rush":
            ready.sort(key=lambda t: (t.deadline or far_future, -t.importance, t.id))
        else:
            ready.sort(key=lambda t: (-t.importance, t.deadline or far_future, t.id))
        chosen = ready[0]
        ordered.append(chosen)
        done.add(chosen.id)
    return ordered


def free_windows(windows, busy):
    free = sorted(windows, key=lambda w: w.start)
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
    return free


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
    ordered = [s for task in task_order(r) for s in p.steps if s.task_id == task.id]
    free = free_windows(r.windows, busy)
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


class GoalWorkflow:
    def __init__(self, store, checkpointer, roles, *, safety_check):
        # Main Workflow nodes share Context and allocate from this module.
        from .main_graph import build_main_graph

        self.store, self.roles, self.safety_check = store, roles, safety_check
        self.graph = build_main_graph(checkpointer)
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
                    {"request": r, "version": 0, "rounds": 0},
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
