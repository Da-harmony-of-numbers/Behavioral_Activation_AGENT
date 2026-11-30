import json
from datetime import UTC, datetime, timedelta
from sqlite3 import Connection
from zoneinfo import ZoneInfo

from app.core.database.app_db import AppDatabase
from app.core.errors import DomainError
from app.core.helpers import dump, now, stable
from app.domains.activity.service import ActivityService
from app.domains.session.service import SessionService
from app.domains.support.safety import SUPPORT_COPY

from .outbox import Outbox
from .repository import NotificationRepository


class NotificationService:
    def __init__(
        self,
        database: AppDatabase,
        repository: NotificationRepository,
        outbox: Outbox,
        sessions: SessionService,
        activity: ActivityService,
    ):
        self.database = database
        self.repository = repository
        self.outbox = outbox
        self.sessions = sessions
        self.activity = activity

    def pending(self, sid: str) -> list[dict]:
        with self.database.read() as db:
            return self.repository.pending_jobs(db, sid)

    def schedule(self, db: Connection, session: dict, payload: dict) -> str:
        sid = session["session_id"]
        if session["support_hold"]:
            raise DomainError("SUPPORT_HOLD", SUPPORT_COPY)
        plan = self.activity.require_plan(db, sid, payload, {"CONFIRMED"})
        instant = datetime.fromisoformat(payload["scheduled_at"])
        self._check_schedule(self.sessions.load_settings(db, sid), instant)
        due_at = instant.astimezone(UTC).isoformat()
        job_id = stable(sid, plan["plan_id"], plan["plan_version"], due_at)
        expires_at = (instant + timedelta(hours=2)).astimezone(UTC).isoformat()
        self.repository.add_job(db, job_id, sid, plan, due_at, expires_at, now())
        self.outbox.add(
            db,
            sid,
            job_id,
            "SCHEDULE_NOTIFICATION",
            {"notification_id": job_id, "due_at": instant.isoformat()},
            plan,
        )
        return "선택한 시각에 알려드릴게요."

    def acknowledge(self, db: Connection, session: dict, payload: dict) -> None:
        job = self.repository.job(db, session["session_id"], payload["notification_id"])
        if not job:
            raise DomainError("NOTIFICATION_NOT_FOUND", "알림을 찾을 수 없어요.", 404)
        if not session["support_hold"] and job["status"] == "PENDING":
            self.repository.set_job_status(db, job["id"], "ACKNOWLEDGED")

    def effects(self, sid: str) -> dict:
        """Return the commands that can still run. Save the others as held, expired or cancelled."""
        with self.database.tx() as db:
            session = self.sessions.load(db, sid)
            ready = []
            for effect in self.repository.pending_effects(db, sid):
                stopped = self._stopped_status(db, session, effect)
                if stopped:
                    self.repository.set_effect_status(db, effect["effect_id"], stopped)
                    continue
                ready.append(
                    {
                        "effect_id": effect["effect_id"],
                        "kind": effect["kind"],
                        "target": effect["target"],
                        "plan_id": effect["plan_id"],
                        "plan_version": effect["plan_version"],
                        "expires_at": effect["expires_at"],
                        "policy_version": effect["policy_version"],
                        "payload": json.loads(effect["payload_json"]),
                        "safety_epoch": effect["epoch"],
                    }
                )
            return {
                "effects": ready,
                "safety_epoch": session["epoch"],
                "support_hold": bool(session["support_hold"]),
            }

    def acknowledge_effect(self, sid: str, effect_id: str, payload: dict) -> dict:
        # Refresh expiry and safety before accepting delayed execution receipts.
        self.effects(sid)
        fingerprint = dump({"effect_id": effect_id, **payload})
        request_id = str(payload.get("request_id") or stable(sid, effect_id, "legacy-ack"))
        with self.database.tx() as db:
            prior = self.repository.receipt(db, sid, request_id)
            if prior:
                if prior["fingerprint"] != fingerprint:
                    raise DomainError("REQUEST_ID_REUSED", "같은 실행 확인 번호의 내용이 달라요.")
                return json.loads(prior["result_json"])
            effect = self.repository.effect(db, sid, effect_id)
            if not effect:
                raise DomainError("EFFECT_NOT_FOUND", "출력 명령을 찾을 수 없어요.", 404)
            status = effect["status"]
            if status == "PENDING":
                if payload["status"] == "SUCCEEDED":
                    status = "ACKNOWLEDGED"
                elif payload["status"] != "FAILED" or not payload["retryable"]:
                    status = payload["status"]
                self.repository.save_effect_result(db, effect_id, status, payload)
            result = {"ok": True, "status": status}
            self.repository.add_receipt(db, sid, request_id, effect_id, fingerprint, result)
            return result

    def erase(self, db: Connection, sid: str):
        self.repository.erase(db, sid)

    def _check_schedule(self, settings, instant):
        if not settings["notification_enabled"]:
            raise DomainError("NOTIFICATIONS_DISABLED", "설정에서 알림을 먼저 선택해 주세요.")
        if instant.tzinfo is None:
            raise DomainError("TIMEZONE_REQUIRED", "시간대가 포함된 시각을 선택해 주세요.", 422)
        local = instant.astimezone(ZoneInfo(settings["timezone"])).strftime("%H:%M")
        start, end = settings["quiet_start"], settings["quiet_end"]
        if start < end:
            quiet = start <= local < end
        else:
            quiet = start > end and (local >= start or local < end)
        if quiet or instant <= datetime.now(UTC):
            raise DomainError(
                "INVALID_SCHEDULE", "알림 허용 시간 안의 이후 시각을 선택해 주세요.", 422
            )

    def _stopped_status(self, db, session, effect):
        """Return the status of an effect that must not run, or None if it can run."""
        if effect["kind"] != "CANCEL_NOTIFICATIONS" and (
            session["support_hold"] or effect["epoch"] != session["epoch"]
        ):
            return "HELD"
        if effect["expires_at"] and datetime.fromisoformat(effect["expires_at"]) <= datetime.now(
            UTC
        ):
            return "EXPIRED"
        if effect["kind"] == "PLAN_CONFIRMED":
            plan = self.activity.load_plan(db, session["session_id"], effect["plan_id"])
            if (
                not plan
                or plan["status"] != "CONFIRMED"
                or session["active_plan_id"] != effect["plan_id"]
            ):
                return "CANCELLED"
        if effect["kind"] == "SCHEDULE_NOTIFICATION":
            payload = json.loads(effect["payload_json"])
            job = self.repository.job_state(db, payload["notification_id"])
            if (
                not job
                or job["status"] != "PENDING"
                or datetime.fromisoformat(job["expires_at"]) < datetime.now(UTC)
            ):
                return "CANCELLED"
        return None
