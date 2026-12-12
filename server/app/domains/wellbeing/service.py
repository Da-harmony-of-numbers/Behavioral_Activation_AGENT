from datetime import UTC, datetime, timedelta
from sqlite3 import Connection
from zoneinfo import ZoneInfo

from app.core.database.app_db import AppDatabase
from app.core.errors import DomainError, workflow_unavailable
from app.domains.session.service import SessionService

from .repository import WellbeingRepository


class WellbeingService:
    """Optional mood and energy check-ins."""

    def __init__(
        self,
        database: AppDatabase,
        repository: WellbeingRepository,
        sessions: SessionService,
    ):
        self.database = database
        self.repository = repository
        self.sessions = sessions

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

    def checkins(self, sid: str) -> list[dict]:
        with self.database.read() as db:
            return self.repository.checkins(db, sid)

    def erase(self, db: Connection, sid: str):
        self.repository.erase(db, sid)
