import hashlib
import secrets
from sqlite3 import Connection

from app.core.database.app_db import AppDatabase
from app.core.errors import DomainError
from app.core.helpers import now, uid

from .repository import SessionRepository
from .schemas import Preferences


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


class SessionService:
    """The session row and its preferences. Methods that take `db` join the caller's transaction."""

    def __init__(self, database: AppDatabase, repository: SessionRepository):
        self.database = database
        self.repository = repository

    def create(self) -> dict:
        sid, token = uid(), secrets.token_urlsafe(32)
        with self.database.tx() as db:
            self.repository.add(
                db,
                sid,
                token_hash(token),
                "오늘 가능한 작은 활동을 함께 골라볼까요?",
                Preferences().model_dump_json(),
                now(),
            )
        return {"session_id": sid, "access_token": token}

    def authenticate(self, token: str) -> str:
        with self.database.read() as db:
            sid = self.repository.find_id(db, token_hash(token))
        if not sid:
            raise DomainError("UNAUTHORIZED", "세션을 다시 연결해 주세요.", 401)
        return sid

    def get(self, sid: str) -> dict:
        with self.database.read() as db:
            return self.load(db, sid)

    def load(self, db: Connection, sid: str) -> dict:
        session = self.repository.find(db, sid)
        if not session:
            raise DomainError("SESSION_NOT_FOUND", "세션을 찾을 수 없어요.", 404)
        return session

    def preferences(self, sid: str) -> dict:
        with self.database.read() as db:
            return self.repository.preferences(db, sid)

    def settings(self, sid: str) -> dict:
        with self.database.read() as db:
            return self.load_settings(db, sid)

    def load_settings(self, db: Connection, sid: str) -> dict:
        return self.repository.settings(db, sid)

    def save_settings(self, db: Connection, sid: str, settings: dict):
        self.repository.save_settings(db, sid, settings)
        self.repository.bump_context(db, sid)

    def context_changed(self, db: Connection, sid: str):
        self.repository.bump_context(db, sid)

    def set_message(self, db: Connection, sid: str, message: str):
        self.repository.set_message(db, sid, message)

    def skip_plan(self, db: Connection, sid: str, plan_id: str | None, message: str):
        self.repository.set_barrier(db, sid, plan_id)
        self.repository.set_message(db, sid, message)

    def finish_plan(self, db: Connection, sid: str, plan_id: str, message: str):
        self.repository.finish_plan(db, sid, plan_id, message)

    def hold(self, db: Connection, sid: str, reason: str, message: str):
        self.repository.hold(db, sid, reason, message)

    def update_hold_reason(self, db: Connection, sid: str, reason: str, strongest: str):
        """Replace the hold reason, unless the strongest one is already recorded."""
        self.repository.update_hold_reason(db, sid, reason, strongest)

    def release(self, db: Connection, sid: str, message: str):
        """End the hold. The new epoch expires every run started before it."""
        self.repository.release(db, sid, message)

    def erase(self, db: Connection, sid: str):
        self.repository.erase(db, sid)
