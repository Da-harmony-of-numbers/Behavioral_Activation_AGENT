"""The request sequence shared by every app.db command."""

import asyncio
import hashlib
import json
from collections import defaultdict
from collections.abc import Callable
from sqlite3 import Connection
from typing import Protocol

from app.core.database.app_db import AppDatabase
from app.core.errors import DomainError
from app.core.helpers import dump, request_id, uid

from .applied import AppliedOperations
from .repository import JournalRepository

# Journal rows for these paths keep the thread name used by the retired activity runtime.
PLAN_THREAD_PATHS = {"intake", "adjustments", "reviews", "visits", "weekly"}

# Runs inside the command's transaction with the session row read at its start.
# It may return a message to show the user.
AppOperation = Callable[[Connection, dict, dict], str | None]


class Sessions(Protocol):
    def get(self, sid: str) -> dict: ...
    def load(self, db: Connection, sid: str) -> dict: ...
    def set_message(self, db: Connection, sid: str, message: str) -> None: ...


class Workspace(Protocol):
    def session_view(self, sid: str) -> dict: ...
    async def state(self, sid: str) -> dict: ...


class AppRequests:
    """Fingerprint, replay, safety, support hold, operation, receipt: always in that order."""

    def __init__(
        self,
        database: AppDatabase,
        journal: JournalRepository,
        operations: AppliedOperations,
        sessions: Sessions,
        workspace: Workspace,
        *,
        support_reason: Callable[[dict], str | None],
        enter_support: Callable[[str, str], None],
        available_on_hold: frozenset[str],
        kept_with_hold: frozenset[str],
    ):
        self.database = database
        self.journal = journal
        self.operations = operations
        self.sessions = sessions
        self.workspace = workspace
        self.support_reason = support_reason
        self.enter_support = enter_support
        self.available_on_hold = available_on_hold
        self.kept_with_hold = kept_with_hold
        self.locks = defaultdict(asyncio.Lock)

    async def run(
        self,
        sid: str,
        path: str,
        payload: dict,
        operation: AppOperation,
        *,
        on_hold: Callable[[str, dict], None] | None = None,
        status: Callable[[str, dict], str] | None = None,
    ) -> dict:
        """Run an operation once and return the workspace with its receipt.

        `on_hold` records input that has to wait for a support hold to end.
        `status` reports an outcome other than APPLIED.
        """
        rid = request_id(payload)
        fingerprint = hashlib.sha256(
            dump({"method": "POST", "path": path, "body": payload}).encode()
        ).hexdigest()
        async with self.locks[(sid, rid)]:
            receipt = self._open(sid, path, rid, fingerprint)
            if receipt is None:
                reason = self.support_reason(payload)
                if reason:
                    # Support takes priority, even over an unavailable operation.
                    self.enter_support(sid, reason)
                    if path in self.kept_with_hold:
                        self._apply(sid, rid, payload, operation)
                elif self.sessions.get(sid)["support_hold"] and path not in self.available_on_hold:
                    if on_hold:
                        on_hold(sid, payload)
                else:
                    self._apply(sid, rid, payload, operation)
                outcome = status(sid, payload) if status else "APPLIED"
                receipt = self._close(sid, path, rid, outcome, bool(reason))
        return {**await self.workspace.state(sid), "operation": receipt}

    def erase(self, db: Connection, sid: str):
        self.journal.erase(db, sid)
        self.operations.erase(db, sid)

    def _open(self, sid, path, rid, fingerprint):
        """Return the receipt of a finished request, or record the request as started."""
        with self.database.read() as db:
            prior = self.journal.find(db, sid, rid)
        if prior is None:
            plan_id = uid()
            thread = (
                f"ba:{sid}:plan:{plan_id}:g1"
                if path in PLAN_THREAD_PATHS
                else f"ba:{sid}:op:{rid}:g1"
            )
            with self.database.tx() as db:
                self.journal.add(db, sid, rid, fingerprint, thread, plan_id)
            return None
        if prior["fingerprint"] != fingerprint:
            raise DomainError("REQUEST_ID_REUSED", "이 요청 번호는 다른 입력에 사용되었어요.")
        if not prior["response_json"]:
            return None
        original = json.loads(prior["response_json"]).get("operation")
        return {**(original or {"request_id": rid, "status": "APPLIED"}), "replayed": True}

    def _apply(self, sid, rid, payload, operation):
        def change(db):
            session = self.sessions.load(db, sid)
            message = operation(db, session, payload)
            if message and not session["support_hold"]:
                self.sessions.set_message(db, sid, message)

        self.operations.apply(sid, "direct:" + rid, {"ok": True}, change)

    def _close(self, sid, path, rid, status, entered_support):
        view = self.workspace.session_view(sid)
        if view["support_hold"] and not entered_support and path not in self.available_on_hold:
            status = "HELD"
        receipt = {"request_id": rid, "status": status, "replayed": False}
        with self.database.tx() as db:
            self.journal.finish(db, sid, rid, {**view, "operation": receipt})
        return receipt
