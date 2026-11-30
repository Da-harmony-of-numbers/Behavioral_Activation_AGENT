import hashlib
import json
from datetime import datetime
from sqlite3 import Connection

from app.core.database.goals_db import GoalsDatabase
from app.core.errors import Conflict
from app.core.helpers import encode, now
from app.core.idempotency.goal_requests import GoalReceipt
from app.domains.world.earth import Earth
from app.domains.world.plaza import Plaza

from .repository import PlanningRepository
from .schemas import Window


class PlanningService:
    """Drafts, approvals, habits and the calendar.

    Methods that take `db` join the caller's transaction. The others open their own.
    """

    def __init__(
        self,
        goals: GoalsDatabase,
        repository: PlanningRepository,
        plaza: Plaza,
        earth: Earth,
    ):
        self.goals = goals
        self.repository = repository
        self.plaza = plaza
        self.earth = earth

    def ensure_user(self, user: str):
        with self.goals.tx() as db:
            self.repository.ensure_user(db, user)
            self.plaza.ensure_origin(db, user)

    # Support hold

    def suspend(self, user: str):
        """Block approvals. The new revision also makes open drafts out of date."""
        self.ensure_user(user)
        with self.goals.tx() as db:
            self.repository.set_support(db, user, True)

    def resume(self, user: str):
        # The host must collect a fresh user input before calling this method.
        with self.goals.tx() as db:
            self.repository.set_support(db, user, False)

    # Calendar

    async def add_calendar_event(self, sid: str, payload: dict, receipt: GoalReceipt):
        # User scope prevents one user's event ID from colliding with another's.
        self.add_event(sid, sid + ":" + payload["event_id"], payload["window"])

    def add_event(self, user: str, event_id: str, window: dict):
        self.ensure_user(user)
        w = Window.model_validate(window)
        with self.goals.tx() as db:
            event = self.repository.event(db, event_id)
            if event and event["user"] != user:
                raise Conflict("EVENT_OWNER_MISMATCH")
            if (
                event
                and datetime.fromisoformat(event["start"]) == w.start
                and datetime.fromisoformat(event["end"]) == w.end
            ):
                return
            self.repository.save_event(db, event_id, user, w.start.isoformat(), w.end.isoformat())
            self.repository.bump_revision(db, user)

    def revision(self, user: str) -> int:
        return self._revision(self.goals.connection, user)

    def busy(self, user: str, ignore_plan: str | None = None) -> list[Window]:
        return self._busy(self.goals.connection, user, ignore_plan)

    def calendar_snapshot(
        self, user: str, ignore_plan: str | None = None
    ) -> tuple[int, list[Window]]:
        with self.goals.tx() as db:
            return self._revision(db, user), self._busy(db, user, ignore_plan)

    def external_events(self, user: str) -> list[dict]:
        return self.repository.external_events(self.goals.connection, user)

    # Habits

    def habit(self, user: str) -> dict | None:
        return self.repository.habit(self.goals.connection, user)

    def save_habit(self, user: str, habit: dict, previous_id: str | None) -> bool:
        """Save the habit unless another run has changed it since `previous_id`."""
        with self.goals.tx() as db:
            current = self.repository.habit(db, user)
            if current == habit:
                return True
            if (current or {}).get("id") != previous_id:
                return False
            self.repository.save_habit(db, user, habit)
            return True

    def daily_plan(self, user: str, day: str) -> dict | None:
        return self.repository.daily_plan(self.goals.connection, user, day)

    # Drafts and approval

    def draft(self, user: str, thread: str, version: int, body: dict) -> dict:
        """Save a draft once per thread version, so a replayed node gets the same draft back."""
        draft_id = hashlib.sha256(f"{thread}:{version}".encode()).hexdigest()[:24]
        draft = {**body, "id": draft_id, "version": version}
        with self.goals.tx() as db:
            existing = self.repository.draft(db, draft_id)
            if existing is not None:
                return existing
            self.repository.add_draft(db, user, thread, draft)
        return draft

    def commit(self, user: str, thread: str, draft: dict) -> dict:
        """Approve a draft. All of its changes, including the Earth record, are one transaction."""
        with self.goals.tx() as db:
            row = self.repository.plan(db, user, draft["id"])
            if not row or row["thread"] != thread or row["version"] != draft["version"]:
                raise Conflict("STALE_PLAN")
            saved = json.loads(row["body"])
            if row["status"] == "CONFIRMED":
                return saved
            if self.repository.latest_version(db, thread) != draft["version"]:
                raise Conflict("STALE_PLAN")
            owner = self.repository.user(db, user)
            if owner["support"]:
                raise Conflict("SUPPORT_HOLD")
            if encode(saved) != encode(draft):
                raise Conflict("DRAFT_MISMATCH")
            if draft.get("mission_day"):
                self._take_mission_day(db, user, draft)
            scheduled = [step for step in draft["steps"] if step["start"] is not None]
            if scheduled and owner["revision"] != draft["calendar_revision"]:
                raise Conflict("CALENDAR_CHANGED")
            approved_at = now()
            replaced = draft.get("replaces_plan_id")
            if replaced:
                self._retire(db, user, replaced, approved_at)
            for step in scheduled:
                self.repository.add_plan_event(db, user, draft["id"], step)
            self.repository.confirm(db, draft["id"], approved_at)
            self.earth.register(db, user, draft, approved_at)
            if scheduled or replaced:
                self.repository.bump_revision(db, user)
        return draft

    def plan(self, user: str, plan_id: str) -> dict:
        return self.load_plan(self.goals.connection, user, plan_id)

    def load_plan(self, db: Connection, user: str, plan_id: str) -> dict:
        plan = self.repository.plan(db, user, plan_id)
        if not plan:
            raise Conflict("PLAN_OWNER_MISMATCH")
        return plan

    def active_plan(self, db: Connection, user: str, plan_id: str | None) -> dict | None:
        return self.repository.active_plan(db, user, plan_id)

    def confirmed_plans(self, user: str) -> list[dict]:
        return self.repository.confirmed_plans(self.goals.connection, user)

    def erase(self, db: Connection, user: str):
        self.repository.erase(db, user)

    def _revision(self, db, user):
        return self.repository.user(db, user)["revision"]

    def _busy(self, db, user, ignore_plan):
        if ignore_plan:
            self.load_plan(db, user, ignore_plan)
        return [Window(**event) for event in self.repository.busy(db, user, ignore_plan)]

    def _take_mission_day(self, db, user, draft):
        habit = self.repository.habit(db, user)
        if not habit or habit["id"] != draft["habit_id"]:
            raise Conflict("HABIT_CHANGED")
        if self.repository.daily_plan(db, user, draft["mission_day"]):
            raise Conflict("MISSION_ALREADY_CONFIRMED")
        self.repository.set_mission_day(db, user, draft["mission_day"], draft["id"])

    def _retire(self, db, user, plan_id, retired_at):
        plan = self.load_plan(db, user, plan_id)
        if plan["status"] != "CONFIRMED" or plan["retired_at"]:
            raise Conflict("STALE_REPLACEMENT")
        self.repository.retire(db, plan_id, retired_at)
