"""Setup for tests that use goals.db without a hosted session, and for older stored data."""

from uuid import uuid4

from app.core.database.goals_db import GoalsDatabase
from app.core.helpers import dump, now
from app.domains.planning.repository import PlanningRepository
from app.domains.planning.service import PlanningService
from app.domains.practice.repository import PracticeRepository
from app.domains.practice.service import PracticeService
from app.domains.workflow.adapter import ServiceGoalRecords
from app.domains.workflow.repository import ThreadRepository
from app.domains.workflow.threads import ThreadService
from app.domains.world.earth import Earth
from app.domains.world.plaza import Plaza
from app.domains.world.repository import EarthRepository, PlazaRepository


class LocalSupport:
    """Uses the support flag in goals.db in place of a hosted session."""

    def __init__(self, goals, planning):
        self.goals, self.planning = goals, planning

    def on_hold(self, user):
        row = self.goals.connection.execute(
            "SELECT support FROM users WHERE id=?", (user,)
        ).fetchone()
        return bool(row and row[0])

    def epoch(self, user):
        return 0

    def enter_from_goal(self, user, reason="goal_input"):
        self.planning.suspend(user)


class Screened:
    """These planning tests start after the hosted readiness check."""

    def readiness_status(self, user):
        return "ready"


class Standalone:
    def __init__(self, path, support=None):
        self.goals = GoalsDatabase(path)
        self.db = self.goals.connection
        self.plaza, self.earth = Plaza(PlazaRepository()), Earth(EarthRepository())
        self.planning = PlanningService(self.goals, PlanningRepository(), self.plaza, self.earth)
        self.support = support or LocalSupport(self.goals, self.planning)
        self.practice = PracticeService(
            self.goals,
            PracticeRepository(),
            self.planning,
            self.support,
            self.plaza,
            self.earth,
            outbox=None,
        )
        self.threads = ThreadService(self.goals, ThreadRepository(), self.planning, self.support)
        self.records = ServiceGoalRecords(
            self.threads, self.support, Screened(), self.planning, self.practice
        )

    def close(self):
        self.goals.close()


class AppReader:
    """Reads app.db rows for assertions."""

    def __init__(self, database):
        self.database = database

    def one(self, sql, args=()):
        with self.database.read() as db:
            row = db.execute(sql, args).fetchone()
        return dict(row) if row else None


def confirmed_activity(container, sid, proposal):
    """Store a plan as the retired activity runtime left it after approval."""
    plan = {"plan_id": str(uuid4()), "plan_version": 1}
    plan_id, saved = plan["plan_id"], dump(proposal)
    with container.database.tx() as db:
        db.execute(
            "INSERT INTO plans(plan_id,session_id,version,status,proposal_json,thread_id,created_at) VALUES (?,?,1,'CONFIRMED',?,'legacy-fixture',?)",
            (plan_id, sid, saved, now()),
        )
        db.execute("INSERT INTO plan_revisions VALUES (?,1,?)", (plan_id, saved))
        db.execute(
            "INSERT INTO approvals(plan_id,version,request_id,created_at) VALUES (?,1,?,?)",
            (plan_id, str(uuid4()), now()),
        )
        db.execute(
            "UPDATE sessions SET current_plan_id=?,active_plan_id=?,context_revision=context_revision+2 WHERE session_id=?",
            (plan_id, plan_id, sid),
        )
        container.outbox.add(db, sid, "approve:" + plan_id, "PLAN_CONFIRMED", {}, plan)
    return plan
