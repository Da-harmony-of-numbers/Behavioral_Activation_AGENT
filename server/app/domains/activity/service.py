from datetime import UTC, datetime, timedelta
from sqlite3 import Connection

from app.core.database.app_db import AppDatabase
from app.core.errors import DomainError, workflow_unavailable
from app.core.helpers import now
from app.domains.notification.outbox import Outbox
from app.domains.session.service import SessionService

from .repository import ActivityRepository


class ActivityService:
    """Plans and records kept from the retired activity runtime."""

    def __init__(
        self,
        database: AppDatabase,
        repository: ActivityRepository,
        sessions: SessionService,
        outbox: Outbox,
    ):
        self.database = database
        self.repository = repository
        self.sessions = sessions
        self.outbox = outbox

    def retired(self, db: Connection, session: dict, payload: dict) -> None:
        raise workflow_unavailable()

    # Events

    def record_event(self, db: Connection, session: dict, payload: dict) -> None:
        # The safety check has already handled a help event.
        record = {"complete": self._complete, "skip": self._skip, "pet": self._pet}[payload["kind"]]
        resolution = "HELD" if session["support_hold"] else record(db, session, payload)
        self.repository.add_device_event(
            db, session["session_id"], payload["event_id"], payload, resolution, now()
        )

    def hold_event(self, sid: str, payload: dict) -> None:
        with self.database.tx() as db:
            self.repository.add_device_event(db, sid, payload["event_id"], payload, "HELD", now())

    def event_status(self, sid: str, payload: dict) -> str:
        with self.database.read() as db:
            resolution = self.repository.resolution(db, sid, payload["event_id"])
        return (
            resolution if resolution in {"DUPLICATE", "NEEDS_CONFIRMATION", "HELD"} else "APPLIED"
        )

    def _complete(self, db, session, payload):
        sid, plan_id, version = session["session_id"], payload["plan_id"], payload["plan_version"]
        plan = self.load_plan(db, sid, plan_id)
        matching = plan and plan["plan_version"] == version
        occurred = (
            datetime.fromisoformat(payload["occurred_at"])
            if payload.get("occurred_at")
            else datetime.now(UTC)
        )
        if matching and self.repository.has_log(db, sid, plan_id, version):
            return "DUPLICATE"
        approval = self.repository.approval(db, plan_id, version) if matching else None
        if not approval or not self._approved_then(approval, occurred, payload):
            self.sessions.set_message(db, sid, "기록할 활동과 입력 시각을 확인해 주세요.")
            return "NEEDS_CONFIRMATION"
        self.repository.add_completion(
            db,
            sid,
            payload["event_id"],
            plan,
            payload["source"],
            occurred.astimezone(UTC).isoformat(),
            now(),
        )
        self.sessions.finish_plan(
            db, sid, plan_id, "작은 행동을 남겼어요. 어떤 경험이었는지 골라볼까요?"
        )
        key = "complete:" + plan_id
        self.outbox.cancel_notifications(db, sid, key, plan_id)
        # Reconciled old events update history without replaying a stale celebration.
        # `session` was read before this change, so it still holds the active plan.
        recent = datetime.now(UTC) - occurred < timedelta(minutes=5)
        if recent and session["active_plan_id"] == plan_id:
            self.outbox.add(db, sid, key, "COMPLETION_FEEDBACK", {"pet": "gentle_nod"}, plan)
        return "RECORDED"

    def _approved_then(self, approval, occurred, payload):
        if occurred.tzinfo is None or occurred > datetime.now(UTC) + timedelta(minutes=5):
            return False
        if occurred < datetime.fromisoformat(approval["created_at"]):
            return False
        if not approval["ended_at"]:
            return True
        return bool(payload.get("occurred_at")) and occurred <= datetime.fromisoformat(
            approval["ended_at"]
        )

    def _skip(self, db, session, payload):
        sid, plan_id = session["session_id"], payload.get("plan_id")
        plan = self.load_plan(db, sid, plan_id)
        if plan_id and (not plan or plan["plan_version"] != payload.get("plan_version")):
            return "NEEDS_CONFIRMATION"
        self.sessions.skip_plan(
            db,
            sid,
            plan["plan_id"] if plan else None,
            "쉬기, 더 작게, 다른 활동 중에서 골라볼까요?",
        )
        return "SKIP"

    def _pet(self, db, session, payload):
        sid = session["session_id"]
        self.sessions.set_message(db, sid, "여기 함께 있어요.")
        self.outbox.add(db, sid, payload["event_id"], "PET_REACTION", {"pet": "rest"})
        return "PET"

    # Plans and records

    def edit_record(self, db: Connection, session: dict, payload: dict) -> str:
        sid = session["session_id"]
        log = self.repository.log(db, sid, payload["event_id"])
        if not log:
            raise DomainError("RECORD_NOT_FOUND", "기록을 찾을 수 없어요.", 404)
        self.repository.correct_log(db, payload["request_id"], log, payload, now())
        self.sessions.context_changed(db, sid)
        # Existing growth remains intact after retrospective corrections.
        return "경험을 수정했어요. 성장 기록은 그대로 유지돼요."

    def require_plan(self, db: Connection, sid: str, payload: dict, statuses: set[str]) -> dict:
        plan = self.load_plan(db, sid, payload["plan_id"])
        if not plan or plan["plan_version"] != payload["plan_version"]:
            raise DomainError(
                "STALE_PLAN", "활동 내용이 바뀌었어요. 현재 카드를 다시 확인해 주세요."
            )
        if plan["status"] not in statuses:
            raise DomainError("PLAN_STATE", "현재 활동 상태를 다시 확인해 주세요.")
        return plan

    def load_plan(self, db: Connection, sid: str, plan_id: str | None) -> dict | None:
        return self.repository.plan(db, sid, plan_id) if plan_id else None

    def overview(self, sid: str, session: dict) -> dict:
        """The activity fields of the session view."""
        with self.database.read() as db:
            return {
                "plan": self.load_plan(db, sid, session["current_plan_id"]),
                "active_plan": self.load_plan(db, sid, session["active_plan_id"]),
                "growth": self.repository.growth(db, sid),
                "history": self.repository.history(db, sid),
                "trace": self.repository.recent_traces(db, sid),
            }

    def skip_count(self, sid: str) -> int:
        with self.database.read() as db:
            return self.repository.skip_count(db, sid)

    def erase(self, db: Connection, sid: str):
        self.repository.erase(db, sid)
