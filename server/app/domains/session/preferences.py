from sqlite3 import Connection
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.core.errors import DomainError
from app.domains.notification.outbox import Outbox

from .service import SessionService


class PreferencesService:
    def __init__(self, sessions: SessionService, outbox: Outbox):
        self.sessions = sessions
        self.outbox = outbox

    def update(self, db: Connection, session: dict, payload: dict) -> str:
        sid, settings = session["session_id"], payload["settings"]
        try:
            ZoneInfo(settings["timezone"])
        except ZoneInfoNotFoundError as exc:
            raise DomainError("TIMEZONE", "올바른 시간대를 선택해 주세요.", 422) from exc
        self.sessions.save_settings(db, sid, settings)
        if not settings["notification_enabled"]:
            self.outbox.disable_notifications(db, sid, "direct:" + payload["request_id"])
        return "설정을 저장했어요."
