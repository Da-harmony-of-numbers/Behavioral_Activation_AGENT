from sqlite3 import Connection

from app.core.database.app_db import AppDatabase
from app.core.database.goals_db import GoalsDatabase
from app.domains.notification.outbox import Outbox
from app.domains.planning.service import PlanningService
from app.domains.session.service import SessionService

from .repository import SupportRepository
from .safety import CLINICAL_SUPPORT, CURRENT_DANGER, SUPPORT_COPY


class SupportService:
    """The support hold. The session row in app.db decides whether it's active."""

    def __init__(
        self,
        database: AppDatabase,
        goals: GoalsDatabase,
        repository: SupportRepository,
        sessions: SessionService,
        outbox: Outbox,
        planning: PlanningService,
    ):
        self.database = database
        self.goals = goals
        self.repository = repository
        self.sessions = sessions
        self.outbox = outbox
        self.planning = planning

    def on_hold(self, sid: str) -> bool:
        return bool(self.sessions.get(sid)["support_hold"])

    def epoch(self, sid: str) -> int:
        return self.sessions.get(sid)["epoch"]

    def enter(self, sid: str, reason: str):
        """Start the hold and stop pending output in one transaction."""
        with self.database.tx() as db:
            session = self.sessions.load(db, sid)
            epoch = session["epoch"]
            if not session["support_hold"]:
                self.sessions.hold(db, sid, reason, SUPPORT_COPY)
                epoch += 1
            self.outbox.hold(db, sid, f"support-cancel:{epoch}")
        if reason in CLINICAL_SUPPORT:
            # The new context revision also makes an earlier review out of date.
            with self.database.tx() as db:
                self.sessions.update_hold_reason(db, sid, reason, CURRENT_DANGER)

    def enter_from_goal(self, sid: str, reason: str = "goal_input"):
        """Start the hold, then block approvals in goals.db."""
        self.enter(sid, reason)
        self.planning.suspend(sid)

    def returned_after(self, user: str, assessment_id: str) -> bool:
        """Whether a reviewed return from support followed this assessment."""
        return self.repository.returned_after(self.goals.connection, user, assessment_id)

    def erase(self, db: Connection, user: str):
        self.repository.erase(db, user)
