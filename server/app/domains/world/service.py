from sqlite3 import Connection

from app.core.database.goals_db import GoalsDatabase
from app.core.errors import Conflict
from app.core.idempotency.goal_requests import GoalReceipt
from app.domains.planning.service import PlanningService
from app.domains.practice.service import PracticeService
from app.domains.session.service import SessionService

from .earth import Earth
from .plaza import Plaza


class WorldService:
    """The user's world choices. Plaza and Earth hold the rules that approvals and completions use."""

    def __init__(
        self,
        goals: GoalsDatabase,
        plaza: Plaza,
        earth: Earth,
        sessions: SessionService,
        planning: PlanningService,
        practice: PracticeService,
    ):
        self.goals = goals
        self.plaza = plaza
        self.earth = earth
        self.sessions = sessions
        self.planning = planning
        self.practice = practice

    def open_earth(self, sid: str):
        zone = self.sessions.settings(sid)["timezone"]
        with self.goals.tx() as db:
            self.earth.begin(db, sid, zone)

    async def begin(self, sid: str, payload: dict, receipt: GoalReceipt):
        self.open_earth(sid)

    async def link(self, sid: str, payload: dict, receipt: GoalReceipt):
        profile = self.sessions.settings(sid).get("value_profile") or {}
        value = profile.get("value") if profile.get("status") == "VALUE_CONFIRMED" else None
        plan_id = payload["plan_id"]
        # The link and its response share one transaction.
        with self.goals.tx() as db:
            plan = self.planning.active_plan(db, sid, plan_id)
            completed = self.practice.completed_steps(db, sid, plan_id)
            if not self.earth.link_task(
                db, sid, payload["world"], plan, payload["task_id"], value, completed
            ):
                raise Conflict("WORLD_TASK_UNAVAILABLE")
            receipt.finish(db)

    async def depart(self, sid: str, payload: dict, receipt: GoalReceipt):
        # The departure and its response share one transaction.
        with self.goals.tx() as db:
            if not self.earth.depart(db, sid, payload["world"], payload["plan_id"]):
                raise Conflict("WORLD_DEPARTURE_UNAVAILABLE")
            receipt.finish(db)

    async def depart_plaza(self, sid: str, payload: dict, receipt: GoalReceipt):
        # The departure and its response share one transaction.
        with self.goals.tx() as db:
            if not self.plaza.depart(db, sid, payload["local_day"]):
                raise Conflict("DEPARTURE_LOCKED")
            receipt.finish(db)

    def overview(self, sid: str) -> dict:
        return {
            "world": self.plaza.snapshot(self.goals.connection, sid),
            "earth": self.earth.snapshot(self.goals.connection, sid),
        }

    def erase(self, db: Connection, user: str):
        self.earth.erase(db, user)
        self.plaza.erase(db, user)
