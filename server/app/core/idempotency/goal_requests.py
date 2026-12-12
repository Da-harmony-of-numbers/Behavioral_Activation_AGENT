"""The request sequence shared by every goals.db command."""

import asyncio
from collections.abc import Awaitable, Callable
from sqlite3 import Connection

from app.core.database.goals_db import GoalsDatabase
from app.core.errors import Conflict
from app.core.helpers import encode, request_id

from .repository import HostRequestRepository


class GoalReceipt:
    """The host_requests row of the command being handled."""

    def __init__(
        self,
        goals: GoalsDatabase,
        repository: HostRequestRepository,
        user: str,
        request_id: str,
        before_interrupt: str | None,
    ):
        self.goals = goals
        self.repository = repository
        self.user = user
        self.request_id = request_id
        self.before_interrupt = before_interrupt

    def remember_interrupt(self, interrupt_id: str):
        """Save which decision is being answered, before the graph resumes."""
        with self.goals.tx() as db:
            self.repository.save_interrupt(db, self.user, self.request_id, interrupt_id)

    def finish(self, db: Connection):
        """Save the response in the caller's transaction."""
        self.repository.finish(db, self.user, self.request_id)


GoalOperation = Callable[[str, dict, GoalReceipt], Awaitable[None]]


class GoalRequests:
    """Fingerprint, replay, epoch, safety, support hold, operation, receipt: always in that order.

    Session deletion uses the same per-session locks. The response is also built under the lock.
    """

    def __init__(
        self,
        goals: GoalsDatabase,
        repository: HostRequestRepository,
        locks: dict[str, asyncio.Lock],
        *,
        ensure_user: Callable[[str], None],
        session: Callable[[str], dict],
        state: Callable[[str], Awaitable[dict]],
        support_reason: Callable[[dict], str | None],
        enter_support: Callable[[str, str], None],
        available_on_hold: frozenset[str],
    ):
        self.goals = goals
        self.repository = repository
        self.locks = locks
        self.ensure_user = ensure_user
        self.session = session
        self.state = state
        self.support_reason = support_reason
        self.enter_support = enter_support
        self.available_on_hold = available_on_hold

    async def run(
        self,
        sid: str,
        action: str,
        payload: dict,
        operation: GoalOperation,
        *,
        applied: Callable[[str, str], bool] | None = None,
    ) -> dict:
        """Run an operation once and return the workspace with its receipt.

        `applied` detects a command that changes the epoch and took effect before its
        receipt was saved, so it's checked before the epoch.
        """
        rid = request_id(payload)
        fingerprint = encode([action, payload])
        async with self.locks[sid]:
            prior = self.repository.find(self.goals.connection, sid, rid)
            if prior and prior["fingerprint"] != fingerprint:
                raise Conflict("REQUEST_ID_REUSED")
            if prior and prior["response"]:
                return await self._respond(sid, rid, replayed=True)
            self.ensure_user(sid)
            session = self.session(sid)
            receipt = GoalReceipt(
                self.goals, self.repository, sid, rid, prior["before_interrupt"] if prior else None
            )
            if applied and applied(sid, rid):
                self._finish(receipt)
                return await self._respond(sid, rid, replayed=True)
            if prior and prior["epoch"] != session["epoch"]:
                raise Conflict("REQUEST_EXPIRED")
            if not prior:
                with self.goals.tx() as db:
                    self.repository.add(db, sid, rid, fingerprint, session["epoch"])
            reason = self.support_reason(payload)
            if reason:
                self.enter_support(sid, reason)
            elif session["support_hold"] and action not in self.available_on_hold:
                raise Conflict("SUPPORT_HOLD")
            else:
                await operation(sid, payload, receipt)
            self._finish(receipt)
            return await self._respond(sid, rid, replayed=False)

    def erase(self, db: Connection, user: str):
        self.repository.erase(db, user)

    def _finish(self, receipt):
        with self.goals.tx() as db:
            receipt.finish(db)

    async def _respond(self, sid, rid, *, replayed):
        result = await self.state(sid)
        held = result["support_hold"] and not replayed
        result["operation"] = {
            "request_id": rid,
            "status": "HELD" if held else "APPLIED",
            "replayed": replayed,
        }
        return result
