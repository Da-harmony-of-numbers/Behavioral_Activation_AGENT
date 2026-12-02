"""Composition root: the only place that wires databases, repositories and services."""

import asyncio
from collections import defaultdict
from contextlib import asynccontextmanager
from pathlib import Path

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver

from app.core.database.app_db import AppDatabase
from app.core.database.goals_db import GoalsDatabase
from app.core.idempotency.app_requests import AppRequests
from app.core.idempotency.applied import AppliedOperations
from app.core.idempotency.goal_requests import GoalRequests
from app.core.idempotency.repository import (
    AppliedOperationRepository,
    HostRequestRepository,
    JournalRepository,
)
from app.domains.activity.repository import ActivityRepository
from app.domains.activity.service import ActivityService
from app.domains.companion.service import CompanionService
from app.domains.notification.outbox import Outbox
from app.domains.notification.repository import NotificationRepository
from app.domains.notification.service import NotificationService
from app.domains.planning.repository import PlanningRepository
from app.domains.planning.service import PlanningService
from app.domains.practice.repository import PracticeRepository
from app.domains.practice.service import PracticeService
from app.domains.session.lifecycle import SessionLifecycle
from app.domains.session.onboarding import OnboardingService
from app.domains.session.preferences import PreferencesService
from app.domains.session.repository import SessionRepository
from app.domains.session.service import SessionService
from app.domains.support.recovery import SupportReturn
from app.domains.support.repository import SupportRepository
from app.domains.support.safety import (
    APP_AVAILABLE_ON_HOLD,
    APP_KEPT_WITH_HOLD,
    GOAL_AVAILABLE_ON_HOLD,
    goal_support_reason,
    safety_reason,
)
from app.domains.support.service import SupportService
from app.domains.voice.realtime import RealtimeCalls
from app.domains.voice.service import VoiceService
from app.domains.wellbeing.repository import ReadinessRepository, WellbeingRepository
from app.domains.wellbeing.service import WellbeingService
from app.domains.workflow.adapter import ServiceGoalRecords
from app.domains.workflow.engine.providers import DemoRoles, RoleProvider
from app.domains.workflow.engine.runner import GoalWorkflow
from app.domains.workflow.repository import ConversationRepository, ThreadRepository
from app.domains.workflow.service import WorkflowService, recent_turns
from app.domains.workflow.threads import ThreadService
from app.domains.workspace.service import WorkspaceService
from app.domains.world.earth import Earth
from app.domains.world.plaza import Plaza
from app.domains.world.repository import EarthRepository, PlazaRepository
from app.domains.world.service import WorldService


class Container:
    def __init__(
        self,
        database: AppDatabase,
        goals: GoalsDatabase,
        saver: BaseCheckpointSaver,
        roles: RoleProvider,
        realtime: RealtimeCalls | None = None,
        voice: dict | None = None,
        *,
        care_checks: bool = True,
    ):
        self.database = database
        self.goals = goals
        support_reason = safety_reason if care_checks else _conversation_or_help
        goal_reason = goal_support_reason if care_checks else _conversation_or_help
        notifications = NotificationRepository()
        support_reviews = SupportRepository()

        # Each service depends only on the ones above it.
        self.sessions = SessionService(database, SessionRepository())
        self.outbox = Outbox(database, notifications, self.sessions)
        self.preferences = PreferencesService(self.sessions, self.outbox)
        self.onboarding = OnboardingService(self.sessions)
        self.plaza = Plaza(PlazaRepository())
        self.earth = Earth(EarthRepository())
        self.planning = PlanningService(goals, PlanningRepository(), self.plaza, self.earth)
        self.support = SupportService(
            database, goals, support_reviews, self.sessions, self.outbox, self.planning
        )
        self.wellbeing = WellbeingService(
            database,
            goals,
            WellbeingRepository(),
            ReadinessRepository(),
            self.sessions,
            self.support,
            care_checks=care_checks,
        )
        self.activity = ActivityService(database, ActivityRepository(), self.sessions, self.outbox)
        self.notifications = NotificationService(
            database, notifications, self.outbox, self.sessions, self.activity
        )
        self.practice = PracticeService(
            goals,
            PracticeRepository(),
            self.planning,
            self.support,
            self.plaza,
            self.earth,
            self.outbox,
        )
        self.world = WorldService(
            goals, self.plaza, self.earth, self.sessions, self.planning, self.practice
        )

        self.companions = CompanionService(roles, self.support)
        self.threads = ThreadService(goals, ThreadRepository(), self.planning, self.support)
        conversations = ConversationRepository()

        def recent(user):
            # The graph is built before WorkflowService, so it reads the shared repository directly.
            with database.read() as db:
                return recent_turns(conversations.messages(db, user))

        records = ServiceGoalRecords(
            self.threads, self.support, self.wellbeing, self.planning, self.practice, recent
        )
        self.engine = GoalWorkflow(records, saver, roles, safety_check=support_reason)
        self.workflow = WorkflowService(database, conversations, self.threads, self.engine)
        self.workspace = WorkspaceService(
            self.sessions,
            self.activity,
            self.wellbeing,
            self.notifications,
            self.planning,
            self.practice,
            self.world,
            self.workflow,
        )

        self.voice = VoiceService(
            realtime or RealtimeCalls(None),
            self.workspace,
            self.workflow,
            self.support,
            safety_reason,
            **(voice or {}),
        )

        operations = AppliedOperations(database, AppliedOperationRepository())
        self.support_return = SupportReturn(
            goals,
            support_reviews,
            operations,
            self.sessions,
            self.planning,
            self.wellbeing,
            self.threads,
        )
        self.app_requests = AppRequests(
            database,
            JournalRepository(),
            operations,
            self.sessions,
            self.workspace,
            support_reason=support_reason,
            enter_support=self.support.enter,
            available_on_hold=APP_AVAILABLE_ON_HOLD,
            kept_with_hold=APP_KEPT_WITH_HOLD,
        )
        session_locks = defaultdict(asyncio.Lock)
        self.goal_requests = GoalRequests(
            goals,
            HostRequestRepository(),
            session_locks,
            ensure_user=self.planning.ensure_user,
            session=self.sessions.get,
            state=self.workspace.state,
            support_reason=goal_reason,
            enter_support=self.support.enter_from_goal,
            available_on_hold=GOAL_AVAILABLE_ON_HOLD,
        )
        self.lifecycle = SessionLifecycle(
            database,
            goals,
            saver,
            session_locks,
            sessions=self.sessions,
            notifications=self.notifications,
            activity=self.activity,
            wellbeing=self.wellbeing,
            support=self.support,
            planning=self.planning,
            practice=self.practice,
            world=self.world,
            threads=self.threads,
            workflow=self.workflow,
            app_requests=self.app_requests,
            goal_requests=self.goal_requests,
        )


def _conversation_or_help(payload: dict) -> str | None:
    # The optional questionnaire and ordinary mission inputs follow the demo setting.
    # A chat message or an explicit request for help still reaches the support handler.
    if payload.get("intent") in {"CHAT", "HABIT_CHAT", "SUPPORT"}:
        return goal_support_reason(payload)
    decision = payload.get("decision") or payload
    if (
        decision.get("action") in {"support", "urgent_help", "HELP"}
        or payload.get("kind") == "help"
    ):
        return safety_reason(payload)
    return None


@asynccontextmanager
async def open_container(
    data_dir: Path,
    roles: RoleProvider | None = None,
    realtime: RealtimeCalls | None = None,
    voice: dict | None = None,
    *,
    care_checks: bool = True,
):
    """Open app.db, goal-checkpoints.db and goals.db, and close them on exit."""
    database = AppDatabase(data_dir)
    async with AsyncSqliteSaver.from_conn_string(str(data_dir / "goal-checkpoints.db")) as saver:
        goals = GoalsDatabase(data_dir / "goals.db")
        try:
            yield Container(
                database,
                goals,
                saver,
                roles or DemoRoles(),
                realtime,
                voice,
                care_checks=care_checks,
            )
        finally:
            goals.close()
