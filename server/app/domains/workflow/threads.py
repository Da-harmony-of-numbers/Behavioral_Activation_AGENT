import json
from sqlite3 import Connection

from app.core.database.goals_db import GoalsDatabase
from app.core.errors import Conflict
from app.core.helpers import encode
from app.domains.planning.service import PlanningService
from app.domains.support.service import SupportService

from .repository import ThreadRepository


class ThreadService:
    """Who owns each graph thread, the support epoch it belongs to, and cached model results."""

    def __init__(
        self,
        goals: GoalsDatabase,
        repository: ThreadRepository,
        planning: PlanningService,
        support: SupportService,
    ):
        self.goals = goals
        self.repository = repository
        self.planning = planning
        self.support = support

    def claim(self, user: str, thread: str, request: dict) -> bool:
        """Record a thread for one exact request. Returns False if it was already recorded."""
        self.planning.ensure_user(user)
        fresh = self._add(user, thread, encode(request))
        epoch = self.support.epoch(user)
        with self.goals.tx() as db:
            self.repository.set_epoch(db, thread, user, epoch)
        self.own(user, thread)
        return fresh

    def own(self, user: str, thread: str):
        """Reject another user's thread, and a thread from before the last return from support."""
        db = self.goals.connection
        row = self.repository.thread(db, thread)
        if not row or row["user"] != user:
            raise Conflict("THREAD_OWNER_MISMATCH")
        epoch = self.repository.epoch(db, thread)
        if (
            epoch is None
            or epoch < 0
            or (epoch != self.support.epoch(user) and not self.support.on_hold(user))
        ):
            raise Conflict("WORKFLOW_EXPIRED")

    def request(self, user: str, thread: str) -> dict | None:
        row = self.repository.thread(self.goals.connection, thread)
        return json.loads(row["input"]) if row and row["user"] == user else None

    def ids(self, user: str) -> list[str]:
        return self.repository.thread_ids(self.goals.connection, user)

    def current(self, user: str) -> str | None:
        return self.repository.current(self.goals.connection, user)

    def set_current(self, user: str, thread: str):
        with self.goals.tx() as db:
            self.repository.set_current(db, user, thread)

    def forget_current(self, user: str):
        with self.goals.tx() as db:
            self.repository.forget_current(db, user)

    def cache(self, key: str, value: dict | None = None) -> dict | None:
        """Return the first value saved for a key, so a replayed node shows the same options."""
        with self.goals.tx() as db:
            if value is not None:
                self.repository.add_cached(db, key, value)
            return self.repository.cached(db, key)

    def erase(self, db: Connection, user: str):
        self.repository.erase(db, user)

    def _add(self, user, thread, body):
        with self.goals.tx() as db:
            row = self.repository.thread(db, thread)
            if not row:
                self.repository.add_thread(db, thread, user, body)
                return True
            if row["user"] != user or row["input"] != body:
                raise Conflict("THREAD_INPUT_CONFLICT")
            return False
