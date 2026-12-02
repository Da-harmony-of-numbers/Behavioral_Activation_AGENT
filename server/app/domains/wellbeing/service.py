from datetime import UTC, datetime, timedelta
from sqlite3 import Connection
from zoneinfo import ZoneInfo

from app.core.database.app_db import AppDatabase
from app.core.database.goals_db import GoalsDatabase
from app.core.errors import DomainError, workflow_unavailable
from app.core.helpers import now
from app.domains.session.service import SessionService
from app.domains.support.service import SupportService

from .repository import ReadinessRepository, WellbeingRepository

READY = {"ready", "ready_light"}


class WellbeingService:
    """Check-ins and PHQ-9 answers, and whether the latest answers allow planning."""

    def __init__(
        self,
        database: AppDatabase,
        goals: GoalsDatabase,
        repository: WellbeingRepository,
        readiness: ReadinessRepository,
        sessions: SessionService,
        support: SupportService,
        *,
        care_checks: bool = True,
    ):
        self.database = database
        self.goals = goals
        self.repository = repository
        self.readiness = readiness
        self.sessions = sessions
        self.support = support
        self.care_checks = care_checks

    def check_in(self, db: Connection, session: dict, payload: dict) -> str:
        if payload["suggest_activity"]:
            raise workflow_unavailable()
        sid = session["session_id"]
        settings = self.sessions.load_settings(db, sid)
        instant = (
            datetime.fromisoformat(payload["occurred_at"])
            if payload["occurred_at"]
            else datetime.now(UTC)
        )
        if instant.tzinfo is None or instant > datetime.now(UTC) + timedelta(minutes=5):
            raise DomainError("EVENT_TIME", "입력 시각을 확인해 주세요.", 422)
        self.repository.add_checkin(
            db,
            payload["request_id"],
            sid,
            instant.astimezone(ZoneInfo(settings["timezone"])).date().isoformat(),
            payload["energy"],
            payload["mood"],
            payload["note"],
            instant.astimezone(UTC).isoformat(),
        )
        self.sessions.context_changed(db, sid)
        return "오늘의 여건을 남겼어요."

    def assess(self, db: Connection, session: dict, payload: dict) -> str:
        self.repository.add_assessment(
            db, payload["request_id"], session["session_id"], payload["answers"], now()
        )
        return "응답을 기록했어요."

    def checkins(self, sid: str) -> list[dict]:
        with self.database.read() as db:
            return self.repository.checkins(db, sid)

    def assessments(self, sid: str) -> list[dict]:
        with self.database.read() as db:
            return self.repository.assessments(db, sid)

    def screening_due(self, assessments: list[dict]) -> bool:
        if not self.care_checks:
            return False
        return not assessments or datetime.fromisoformat(
            assessments[0]["created_at"]
        ) < datetime.now(UTC) - timedelta(days=7)

    # Readiness

    def readiness_status(self, user: str) -> str:
        # 돌봄 확인을 끄면 설문 없이 바로 계획으로 간다.
        if not self.care_checks:
            return "ready"
        return self._status(user, self._latest_assessment(user))

    def is_ready(self, user: str) -> bool:
        return self.readiness_status(user) in READY

    def confirm_readiness(self, user: str, status: str) -> bool:
        """Accept a safety answer only if it still applies to the latest assessment."""
        screen = self._latest_assessment(user)
        if not screen or self._status(user, screen) != status:
            return False
        with self.goals.tx() as db:
            self.readiness.acknowledge(db, user, screen["id"])
        return True

    def clear_readiness(self, db: Connection, user: str):
        self.readiness.erase(db, user)

    def erase(self, db: Connection, sid: str):
        self.repository.erase(db, sid)

    def _latest_assessment(self, user):
        with self.database.read() as db:
            return self.repository.latest_assessment(db, user)

    def _status(self, user, screen):
        if screen is None:
            return "missing"
        if screen["item9"] > 0 and not self.support.returned_after(user, screen["id"]):
            return "concern"
        acknowledged = self.readiness.acknowledged_assessment(self.goals.connection, user)
        if acknowledged == screen["id"]:
            return "ready_light" if screen["total"] >= 20 else "ready"
        return "high" if screen["total"] >= 20 else "check"
