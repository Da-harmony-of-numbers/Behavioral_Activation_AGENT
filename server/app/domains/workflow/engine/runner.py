"""Starts, resumes and reads Main Workflow threads."""

import asyncio
import hashlib
from collections import defaultdict

from langgraph.types import Command

from app.core.errors import Conflict
from app.core.helpers import encode
from app.domains.workflow.ports import GoalRecords
from app.domains.workflow.schemas import Decision, GoalRequest

from .context import Context
from .main_graph import build_main_graph


class GoalWorkflow:
    def __init__(self, records: GoalRecords, checkpointer, roles, *, safety_check):
        self.records, self.roles, self.safety_check = records, roles, safety_check
        self.graph = build_main_graph(checkpointer)
        self.locks = defaultdict(asyncio.Lock)

    @staticmethod
    def thread_id(user, request_id):
        return hashlib.sha256(encode([user, request_id]).encode()).hexdigest()

    def config(self, thread):
        return {"configurable": {"thread_id": thread}, "recursion_limit": 80}

    def context(self, user, thread):
        return Context(user, thread, self.records, self.roles, self.safety_check)

    async def start(self, user, request):
        r = GoalRequest.model_validate(request).model_dump(mode="json")
        thread = self.thread_id(user, r["request_id"])
        async with self.locks[thread]:
            self.records.claim(user, thread, r)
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
        self.records.own(user, thread)
        d = Decision.model_validate(decision).model_dump(mode="json")
        async with self.locks[thread]:
            if self.safety_check(d):
                self.records.enter_support(user)
            if self.records.supported(user):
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
        self.records.own(user, thread)
        if self.records.supported(user):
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
