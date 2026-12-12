from datetime import UTC, datetime, timedelta
from sqlite3 import Connection

from app.core.database.app_db import AppDatabase
from app.core.helpers import now, stable
from app.domains.session.service import SessionService

from .repository import NotificationRepository

NOTIFICATION_KINDS = {"SCHEDULE_NOTIFICATION", "CANCEL_NOTIFICATIONS"}


class Outbox:
    """Saves output commands for the app, in the same transaction as the change behind them."""

    def __init__(
        self, database: AppDatabase, repository: NotificationRepository, sessions: SessionService
    ):
        self.database = database
        self.repository = repository
        self.sessions = sessions

    def send(self, sid: str, key: str, kind: str, payload: dict):
        """Save an effect for a goals.db change. The stable key makes a retry safe."""
        with self.database.tx() as db:
            self.add(db, sid, key, kind, payload)

    def add(
        self,
        db: Connection,
        sid: str,
        key: str,
        kind: str,
        payload: dict,
        plan: dict | None = None,
    ):
        target = "notification" if kind in NOTIFICATION_KINDS else "app"
        if kind == "CANCEL_NOTIFICATIONS":
            expires_at = None
        elif kind == "SCHEDULE_NOTIFICATION":
            expires_at = payload["due_at"]
        else:
            expires_at = (datetime.now(UTC) + timedelta(minutes=5)).isoformat()
        self.repository.add_effect(
            db,
            stable(sid, key, kind, target),
            sid,
            plan,
            kind,
            payload,
            self.sessions.load(db, sid)["epoch"],
            now(),
            target,
            expires_at,
        )

    def cancel_notifications(self, db: Connection, sid: str, key: str, plan_id: str | None = None):
        # Include already scheduled/acknowledged jobs: OS cancellation is a separate command.
        jobs = self.repository.job_ids(db, sid, plan_id)
        for job in jobs:
            self.repository.set_job_status(db, job, "CANCELLED")
        if jobs:
            self.add(db, sid, key, "CANCEL_NOTIFICATIONS", {"notification_ids": jobs})

    def disable_notifications(self, db: Connection, sid: str, key: str):
        self.repository.set_pending_jobs(db, sid, "CANCELLED")
        self.repository.cancel_scheduling_effects(db, sid)
        self.cancel_notifications(db, sid, key)

    def hold(self, db: Connection, sid: str, key: str):
        """Stop pending output during support, and cancel notifications on the device."""
        self.repository.set_pending_jobs(db, sid, "HELD")
        self.repository.hold_effects(db, sid)
        self.cancel_notifications(db, sid, key)
