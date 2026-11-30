import asyncio

from langgraph.checkpoint.base import BaseCheckpointSaver

from app.core.database.app_db import AppDatabase
from app.core.database.goals_db import GoalsDatabase
from app.core.idempotency.app_requests import AppRequests
from app.core.idempotency.goal_requests import GoalRequests
from app.domains.activity.service import ActivityService
from app.domains.notification.service import NotificationService
from app.domains.planning.service import PlanningService
from app.domains.practice.service import PracticeService
from app.domains.support.service import SupportService
from app.domains.wellbeing.service import WellbeingService
from app.domains.workflow.service import WorkflowService
from app.domains.workflow.threads import ThreadService
from app.domains.world.service import WorldService

from .service import SessionService


class SessionLifecycle:
    """Creates a session, and erases it from app.db, goals.db and the checkpoints."""

    def __init__(
        self,
        database: AppDatabase,
        goals: GoalsDatabase,
        saver: BaseCheckpointSaver,
        locks: dict[str, asyncio.Lock],
        *,
        sessions: SessionService,
        notifications: NotificationService,
        activity: ActivityService,
        wellbeing: WellbeingService,
        support: SupportService,
        planning: PlanningService,
        practice: PracticeService,
        world: WorldService,
        threads: ThreadService,
        workflow: WorkflowService,
        app_requests: AppRequests,
        goal_requests: GoalRequests,
    ):
        self.database = database
        self.goals = goals
        self.saver = saver
        self.locks = locks
        self.sessions = sessions
        self.notifications = notifications
        self.activity = activity
        self.wellbeing = wellbeing
        self.support = support
        self.planning = planning
        self.practice = practice
        self.world = world
        self.threads = threads
        self.workflow = workflow
        self.app_requests = app_requests
        self.goal_requests = goal_requests

    def create(self) -> dict:
        created = self.sessions.create()
        self.world.open_earth(created["session_id"])
        return created

    async def delete(self, sid: str):
        # Goal commands use the same lock, so none can run while the session is being erased.
        async with self.locks[sid]:
            for thread in self.threads.ids(sid):
                await self.saver.adelete_thread(thread)
            with self.goals.tx() as db:
                self.world.erase(db, sid)
                self.practice.erase(db, sid)
                self.planning.erase(db, sid)
                self.threads.erase(db, sid)
                self.wellbeing.clear_readiness(db, sid)
                self.support.erase(db, sid)
                self.goal_requests.erase(db, sid)
            # Foreign keys decide this order: notifications refer to plans, and
            # every table refers to the session.
            with self.database.tx() as db:
                self.notifications.erase(db, sid)
                self.activity.erase(db, sid)
                self.wellbeing.erase(db, sid)
                self.workflow.erase_messages(db, sid)
                self.app_requests.erase(db, sid)
                self.sessions.erase(db, sid)
