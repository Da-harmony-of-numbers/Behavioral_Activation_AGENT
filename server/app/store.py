import hashlib
import json
import secrets
from datetime import UTC, datetime, timedelta
from uuid import NAMESPACE_URL, uuid4, uuid5
from zoneinfo import ZoneInfo

from .db import dump, now
from .errors import DomainError
from .models import ExperienceView, Preferences, RecordDetails, SessionView
from .safety import SUPPORT_COPY


def uid() -> str:
    return str(uuid4())


def stable(*parts) -> str:
    return str(uuid5(NAMESPACE_URL, ":".join(str(x) for x in parts)))


class Store:
    def __init__(self, db, mode):
        self.db, self.mode = db, mode

    def create_session(self):
        sid, token = uid(), secrets.token_urlsafe(32)
        with self.db.tx() as db:
            db.execute(
                "INSERT INTO sessions(session_id,token_hash,message,created_at) VALUES (?,?,?,?)",
                (
                    sid,
                    hashlib.sha256(token.encode()).hexdigest(),
                    "오늘 가능한 작은 활동을 함께 골라볼까요?",
                    now(),
                ),
            )
            db.execute(
                "INSERT INTO preferences(session_id,settings_json,last_seen) VALUES (?,?,?)",
                (sid, Preferences().model_dump_json(), now()),
            )
        return {"session_id": sid, "access_token": token}

    def authenticate(self, token):
        row = self.db.one(
            "SELECT session_id FROM sessions WHERE token_hash=?",
            (hashlib.sha256(token.encode()).hexdigest(),),
        )
        if not row:
            raise DomainError("UNAUTHORIZED", "세션을 다시 연결해 주세요.", 401)
        return row["session_id"]

    def session(self, sid, db=None):
        row = (
            db.execute("SELECT * FROM sessions WHERE session_id=?", (sid,)).fetchone()
            if db
            else self.db.one("SELECT * FROM sessions WHERE session_id=?", (sid,))
        )
        if not row:
            raise DomainError("SESSION_NOT_FOUND", "세션을 찾을 수 없어요.", 404)
        return dict(row)

    def plan(self, sid, pid, db=None):
        if not pid:
            return None
        if db:
            row = db.execute(
                "SELECT * FROM plans WHERE session_id=? AND plan_id=?", (sid, pid)
            ).fetchone()
            row = dict(row) if row else None
        else:
            row = self.db.one("SELECT * FROM plans WHERE session_id=? AND plan_id=?", (sid, pid))
        if not row:
            return None
        proposal = json.loads(row["proposal_json"])
        return {
            **proposal["primary"],
            "alternatives": proposal["alternatives"],
            "plan_id": pid,
            "plan_version": row["version"],
            "status": row["status"],
            "created_at": row["created_at"],
            "review": json.loads(row["review_json"]) if row["review_json"] else None,
        }

    def require_plan(self, sid, payload, db=None, statuses=None):
        p = self.plan(sid, str(payload.get("plan_id", "")), db)
        if not p or p["plan_version"] != payload.get("plan_version"):
            raise DomainError(
                "STALE_PLAN", "활동 내용이 바뀌었어요. 현재 카드를 다시 확인해 주세요."
            )
        if statuses and p["status"] not in statuses:
            raise DomainError("PLAN_STATE", "현재 활동 상태를 다시 확인해 주세요.")
        return p

    def context(self, sid):
        s = self.session(sid)
        pref = self.db.one("SELECT * FROM preferences WHERE session_id=?", (sid,))
        history = self.db.rows(
            "SELECT l.event_id,l.outcome,l.title,l.created_at,d.details_json FROM activity_logs l LEFT JOIN record_details d ON d.event_id=l.event_id WHERE l.session_id=? AND l.created_at>=? ORDER BY l.created_at DESC LIMIT 10",
            (sid, (datetime.now(UTC) - timedelta(days=7)).isoformat()),
        )
        details = [json.loads(r["details_json"]) for r in history if r["details_json"]]
        ratings = {
            key: [r[key] for r in details if r.get(key) is not None]
            for key in ["pleasure", "importance", "mood_before", "mood_after"]
        }
        checkins = self.db.rows(
            "SELECT local_date,mood,energy FROM checkins WHERE session_id=? AND created_at>=? ORDER BY created_at DESC LIMIT 14",
            (sid, (datetime.now(UTC) - timedelta(days=7)).isoformat()),
        )
        settings = json.loads(pref["settings_json"])
        from zoneinfo import ZoneInfo

        today = datetime.now(ZoneInfo(settings["timezone"])).date().isoformat()
        latest = next(
            (r for r in checkins if r["local_date"] == today and r["energy"] is not None), None
        )
        return dict(
            today_conditions={"energy": latest["energy"]} if latest else {},
            profile=json.loads(s["profile_json"]) if s["profile_json"] else None,
            plan=self.plan(sid, s["current_plan_id"]),
            active_plan=self.plan(sid, s["active_plan_id"]),
            support_hold=bool(s["support_hold"]),
            safety_epoch=s["epoch"],
            context_revision=s["context_revision"],
            history_summary={
                "count": len(history),
                "records": [{k: v for k, v in r.items() if k != "details_json"} for r in history],
                "reflections": [
                    {"event_id": r["event_id"], **json.loads(r["details_json"])}
                    for r in history
                    if r["details_json"]
                ],
                "ratings": {key: sum(v) / len(v) if v else None for key, v in ratings.items()},
                "recent_barriers": [r["barrier"] for r in details if r.get("barrier")],
                "checkins": checkins,
                "recent_messages": self.db.rows(
                    "SELECT role,content FROM conversations WHERE session_id=? ORDER BY created_at DESC LIMIT 10",
                    (sid,),
                )[::-1],
                **{
                    k: sum(r["outcome"] == k for r in history)
                    for k in ("COMPLETED", "PARTIAL", "NOT_COMPLETED", "PAUSED")
                },
            },
            settings=json.loads(pref["settings_json"]),
            resting=bool(pref["resting"]),
        )

    def check_context(self, sid, expected, db):
        current = self.session(sid, db)
        if current["support_hold"] or current["epoch"] != expected["safety_epoch"]:
            raise DomainError("SUPPORT_HOLD", "지원 화면에서 안전 상태를 먼저 확인해 주세요.")
        if current["context_revision"] != expected["context_revision"]:
            raise DomainError(
                "CONTEXT_CHANGED", "여건이 바뀌었어요. 현재 내용을 다시 확인해 주세요."
            )
        return current

    def trace(self, sid, node, detail):
        with self.db.tx() as db:
            db.execute(
                "INSERT INTO traces(session_id,node,detail,created_at) VALUES (?,?,?,?)",
                (sid, node, detail, now()),
            )

    def effect(self, db, sid, key, kind, payload=None, plan=None):
        s = self.session(sid, db)
        payload = payload or {}
        targets = {
            "COMPLETION_FEEDBACK": ["app", "clicker"],
            "DEVICE_OFF": ["clicker"],
            "SCHEDULE_NOTIFICATION": ["notification"],
            "CANCEL_NOTIFICATIONS": ["notification"],
        }.get(kind, ["app"])
        for target in targets:
            part = payload
            if kind == "COMPLETION_FEEDBACK":
                part = {k: v for k, v in payload.items() if (k == "pet") == (target == "app")}
            expires = (
                None
                if kind in {"DEVICE_OFF", "CANCEL_NOTIFICATIONS"}
                else (datetime.now(UTC) + timedelta(minutes=5)).isoformat()
            )
            if kind == "SCHEDULE_NOTIFICATION":
                expires = payload["due_at"]
            db.execute(
                "INSERT OR IGNORE INTO effects(effect_id,session_id,plan_id,plan_version,kind,payload_json,epoch,status,created_at,target,expires_at) VALUES (?,?,?,?,?,?,?,'PENDING',?,?,?)",
                (
                    stable(sid, key, kind, target),
                    sid,
                    plan["plan_id"] if plan else None,
                    plan["plan_version"] if plan else None,
                    kind,
                    dump(part),
                    s["epoch"],
                    now(),
                    target,
                    expires,
                ),
            )

    def cancel_notifications(self, db, sid, key, plan_id=None):
        # Include already scheduled/acknowledged jobs: OS cancellation is a separate command.
        query = "SELECT id FROM notification_jobs WHERE session_id=?"
        args = [sid]
        if plan_id:
            query += " AND plan_id=?"
            args.append(plan_id)
        jobs = [r[0] for r in db.execute(query, args).fetchall()]
        for job in jobs:
            db.execute("UPDATE notification_jobs SET status='CANCELLED' WHERE id=?", (job,))
        if jobs:
            self.effect(db, sid, key, "CANCEL_NOTIFICATIONS", {"notification_ids": jobs})

    def support(self, sid, reason):
        with self.db.tx() as db:
            s = self.session(sid, db)
            if not s["support_hold"]:
                db.execute(
                    "UPDATE sessions SET support_hold=1,support_reason=?,epoch=epoch+1,context_revision=context_revision+1,message=? WHERE session_id=?",
                    (reason, SUPPORT_COPY, sid),
                )
            else:
                # A new help signal invalidates a re-entry submitted against an older view.
                db.execute(
                    "UPDATE sessions SET context_revision=context_revision+1 WHERE session_id=?",
                    (sid,),
                )
            db.execute(
                "UPDATE notification_jobs SET status='HELD' WHERE session_id=? AND status='PENDING'",
                (sid,),
            )
            db.execute(
                "UPDATE effects SET status='HELD' WHERE session_id=? AND status='PENDING' AND kind NOT IN ('DEVICE_OFF','CANCEL_NOTIFICATIONS')",
                (sid,),
            )
            self.cancel_notifications(
                db, sid, f"support-cancel:{s['epoch'] if s['support_hold'] else s['epoch'] + 1}"
            )
            self.effect(
                db,
                sid,
                f"support:{s['epoch'] if s['support_hold'] else s['epoch'] + 1}",
                "DEVICE_OFF",
                {"led": "off", "vibration": "off"},
            )

    def resume_support(self, sid, request_id, payload):
        """Release a checked re-entry once; earlier plans and effects stay retired."""
        key = "support-resume:" + request_id
        with self.db.tx() as db:
            done = self.applied(sid, key, db)
            if done:
                self.check_context(sid, done, db)
                return
            s = self.session(sid, db)
            if not s["support_hold"]:
                raise DomainError("SUPPORT_NOT_ACTIVE", "현재 화면을 새로 확인해 주세요.")
            if s["context_revision"] != payload["support_revision"]:
                raise DomainError(
                    "STALE_SUPPORT", "상태가 바뀌었어요. 현재 내용을 다시 알려주세요."
                )
            db.execute(
                "UPDATE approvals SET ended_at=? WHERE ended_at IS NULL AND plan_id IN (SELECT plan_id FROM plans WHERE session_id=?)",
                (now(), sid),
            )
            db.execute(
                "UPDATE plans SET status=CASE WHEN status='DRAFT' THEN 'CANCELLED' ELSE 'PAUSED' END WHERE session_id=? AND status IN ('DRAFT','CONFIRMED')",
                (sid,),
            )
            db.execute(
                "UPDATE notification_jobs SET status='CANCELLED' WHERE session_id=? AND status IN ('PENDING','HELD')",
                (sid,),
            )
            db.execute(
                "UPDATE effects SET status='CANCELLED' WHERE session_id=? AND status IN ('PENDING','HELD') AND kind NOT IN ('DEVICE_OFF','CANCEL_NOTIFICATIONS')",
                (sid,),
            )
            db.execute("UPDATE preferences SET barrier_plan_id=NULL WHERE session_id=?", (sid,))
            db.execute(
                "UPDATE sessions SET support_hold=0,support_reason=NULL,epoch=epoch+1,context_revision=context_revision+1,current_plan_id=NULL,active_plan_id=NULL,message=? WHERE session_id=?",
                ("지금의 이야기를 다시 들려주세요.", sid),
            )
            db.execute(
                "INSERT OR IGNORE INTO conversations VALUES (?,?,?,?,?)",
                (stable(sid, key, "user"), sid, "user", payload["message"], now()),
            )
            self.mark(
                sid,
                key,
                {"context_revision": s["context_revision"] + 1, "safety_epoch": s["epoch"] + 1},
                db,
            )

    def applied(self, sid, key, db):
        row = db.execute(
            "SELECT result_json FROM applied_operations WHERE session_id=? AND operation_key=?",
            (sid, key),
        ).fetchone()
        return json.loads(row[0]) if row else None

    def mark(self, sid, key, result, db):
        db.execute("INSERT INTO applied_operations VALUES (?,?,?)", (sid, key, dump(result)))

    def save_draft(self, ctx, expected, proposal, decision=None):
        key = "draft:" + ctx.request_id
        with self.db.tx() as db:
            done = self.applied(ctx.session_id, key, db)
            if done:
                return done
            s = self.check_context(ctx.session_id, expected, db)
            current = self.plan(ctx.session_id, s["current_plan_id"], db)
            revise = bool(decision and decision["decision"] == "revise")
            if revise:
                current = self.require_plan(ctx.session_id, decision, db, {"DRAFT"})
                pid, version = current["plan_id"], current["plan_version"] + 1
                db.execute(
                    "UPDATE plans SET version=?,proposal_json=? WHERE plan_id=?",
                    (version, dump(proposal), pid),
                )
            else:
                if current and current["status"] == "DRAFT":
                    raise DomainError("DRAFT_PENDING", "먼저 현재 초안을 선택하거나 취소해 주세요.")
                pid, version = ctx.new_plan_id, 1
                db.execute(
                    "INSERT INTO plans(plan_id,session_id,version,status,proposal_json,thread_id,created_at) VALUES (?,?,?,'DRAFT',?,?,?)",
                    (pid, ctx.session_id, version, dump(proposal), ctx.thread_id, now()),
                )
                if current:
                    db.execute("INSERT INTO plan_links VALUES (?,?)", (pid, current["plan_id"]))
            db.execute("INSERT INTO plan_revisions VALUES (?,?,?)", (pid, version, dump(proposal)))
            db.execute(
                "UPDATE sessions SET current_plan_id=?,context_revision=context_revision+1,message=? WHERE session_id=?",
                (pid, "이 활동으로 정할까요? 선택한 뒤에 실행을 도울게요.", ctx.session_id),
            )
            ref = {"plan_id": pid, "plan_version": version}
            self.mark(ctx.session_id, key, ref, db)
            return ref

    def confirm(self, ctx, expected, decision):
        key = "approve:" + ctx.request_id
        with self.db.tx() as db:
            if self.applied(ctx.session_id, key, db):
                return
            s = self.check_context(ctx.session_id, expected, db)
            p = self.require_plan(ctx.session_id, decision, db, {"DRAFT"})
            if s["current_plan_id"] != p["plan_id"]:
                raise DomainError("STALE_PLAN", "현재 선택 중인 활동을 확인해 주세요.")
            db.execute(
                "UPDATE approvals SET ended_at=? WHERE ended_at IS NULL AND plan_id IN (SELECT plan_id FROM plans WHERE session_id=? AND status='CONFIRMED')",
                (now(), ctx.session_id),
            )
            self.cancel_notifications(db, ctx.session_id, key)
            db.execute(
                "UPDATE plans SET status='PAUSED' WHERE session_id=? AND status='CONFIRMED'",
                (ctx.session_id,),
            )
            db.execute(
                "UPDATE notification_jobs SET status='CANCELLED' WHERE session_id=? AND status='PENDING'",
                (ctx.session_id,),
            )
            db.execute("UPDATE plans SET status='CONFIRMED' WHERE plan_id=?", (p["plan_id"],))
            db.execute(
                "INSERT INTO approvals(plan_id,version,request_id,created_at) VALUES (?,?,?,?)",
                (p["plan_id"], p["plan_version"], ctx.request_id, now()),
            )
            db.execute(
                "UPDATE sessions SET active_plan_id=?,context_revision=context_revision+1,message=? WHERE session_id=?",
                (
                    p["plan_id"],
                    "정한 활동을 시작해 볼까요? 마치면 한 번 눌러 알려주세요.",
                    ctx.session_id,
                ),
            )
            db.execute(
                "UPDATE preferences SET resting=0,barrier_plan_id=NULL WHERE session_id=?",
                (ctx.session_id,),
            )
            self.effect(db, ctx.session_id, key, "PLAN_CONFIRMED", {}, p)
            settings = json.loads(
                db.execute(
                    "SELECT settings_json FROM preferences WHERE session_id=?", (ctx.session_id,)
                ).fetchone()[0]
            )
            if settings["notification_enabled"]:
                zone = ZoneInfo(settings["timezone"])
                hour, minute = map(int, settings["reminder_time"].split(":"))
                instant = datetime.now(zone).replace(
                    hour=hour, minute=minute, second=0, microsecond=0
                )
                if instant <= datetime.now(zone):
                    instant += timedelta(days=1)
                try:
                    self.schedule(db, ctx.session_id, p, instant)
                except DomainError as exc:
                    if exc.code != "INVALID_SCHEDULE":
                        raise
            self.mark(ctx.session_id, key, {"ok": True}, db)

    def finish(self, ctx, message, decision=None, expected=None):
        key = "finish:" + ctx.request_id
        with self.db.tx() as db:
            if self.applied(ctx.session_id, key, db):
                return
            s = self.session(ctx.session_id, db)
            if not s["support_hold"]:
                if expected:
                    self.check_context(ctx.session_id, expected, db)
                if decision and decision["decision"] == "cancel":
                    p = self.require_plan(ctx.session_id, decision, db, {"DRAFT"})
                    db.execute(
                        "UPDATE plans SET status='CANCELLED' WHERE plan_id=?", (p["plan_id"],)
                    )
                    db.execute(
                        "UPDATE sessions SET current_plan_id=active_plan_id,context_revision=context_revision+1 WHERE session_id=?",
                        (ctx.session_id,),
                    )
                if message:
                    db.execute(
                        "UPDATE sessions SET message=? WHERE session_id=?",
                        (message, ctx.session_id),
                    )
                self.effect(db, ctx.session_id, key, "PET_MESSAGE", {"text": message})
            self.mark(ctx.session_id, key, {"ok": True}, db)

    def view(self, sid):
        s = self.session(sid)
        pref = self.db.one("SELECT * FROM preferences WHERE session_id=?", (sid,))
        settings = Preferences.model_validate_json(pref["settings_json"])
        history = self.db.rows(
            "SELECT * FROM activity_logs WHERE session_id=? ORDER BY created_at DESC", (sid,)
        )
        for h in history:
            h.pop("session_id")
            d = self.db.one(
                "SELECT details_json FROM record_details WHERE event_id=?", (h["event_id"],)
            )
            h["details"] = json.loads(d["details_json"]) if d else RecordDetails().model_dump()
        trace = self.db.rows(
            "SELECT node,detail,created_at FROM traces WHERE session_id=? ORDER BY id DESC LIMIT 40",
            (sid,),
        )[::-1]
        checkins = self.db.rows(
            "SELECT id,local_date,energy,mood,note,created_at FROM checkins WHERE session_id=? ORDER BY created_at DESC",
            (sid,),
        )
        assessments = self.db.rows(
            "SELECT id,total,item9,created_at FROM assessments WHERE session_id=? ORDER BY created_at DESC",
            (sid,),
        )
        conversations = self.db.rows(
            "SELECT id,role,content,created_at FROM conversations WHERE session_id=? ORDER BY created_at",
            (sid,),
        )
        notifications = (
            self.db.rows(
                "SELECT id,plan_id,plan_version,due_at,expires_at,status FROM notification_jobs WHERE session_id=? AND status='PENDING'",
                (sid,),
            )
            if not s["support_hold"]
            else []
        )
        growth = self.db.one("SELECT COUNT(*) AS n FROM growth_records WHERE session_id=?", (sid,))[
            "n"
        ]
        exp = ExperienceView(
            settings=settings,
            checkins=checkins,
            assessments=assessments,
            conversations=conversations,
            notifications=notifications,
            weekly=json.loads(s["weekly_json"]) if s["weekly_json"] else None,
            resting=bool(pref["resting"]),
            barrier_plan_id=pref["barrier_plan_id"],
            days_away=max(0, (datetime.now(UTC) - datetime.fromisoformat(pref["last_seen"])).days),
            skip_count=self.db.one(
                "SELECT COUNT(*) AS n FROM device_events WHERE session_id=? AND resolution='SKIP'",
                (sid,),
            )["n"],
            device_issues=self.db.rows(
                "SELECT id,resolution,created_at FROM device_events WHERE session_id=? AND resolution NOT IN ('RECORDED','PET','SKIP')",
                (sid,),
            ),
            phq9_due=not assessments
            or datetime.fromisoformat(assessments[0]["created_at"])
            < datetime.now(UTC) - timedelta(days=7),
        )
        return SessionView(
            support_revision=s["context_revision"],
            state_revision=s["state_revision"],
            session_id=sid,
            mode=self.mode,
            profile=json.loads(s["profile_json"]) if s["profile_json"] else None,
            plan=self.plan(sid, s["current_plan_id"]),
            active_plan=self.plan(sid, s["active_plan_id"]),
            support_hold=bool(s["support_hold"]),
            support_reason=s["support_reason"],
            message=s["message"],
            growth=growth,
            history=history,
            trace=trace,
            experience=exp,
        ).model_dump(mode="json")

    def schedule(self, db, sid, p, instant):
        settings = json.loads(
            db.execute(
                "SELECT settings_json FROM preferences WHERE session_id=?", (sid,)
            ).fetchone()[0]
        )
        if not settings["notification_enabled"]:
            raise DomainError("NOTIFICATIONS_DISABLED", "설정에서 알림을 먼저 선택해 주세요.")
        if instant.tzinfo is None:
            raise DomainError("TIMEZONE_REQUIRED", "시간대가 포함된 시각을 선택해 주세요.", 422)
        local = instant.astimezone(ZoneInfo(settings["timezone"]))
        t = local.strftime("%H:%M")
        start, end = settings["quiet_start"], settings["quiet_end"]
        quiet = (
            (start <= t < end) if start < end else (t >= start or t < end) if start > end else False
        )
        if quiet or instant <= datetime.now(UTC):
            raise DomainError(
                "INVALID_SCHEDULE", "알림 허용 시간 안의 이후 시각을 선택해 주세요.", 422
            )
        ident = stable(sid, p["plan_id"], p["plan_version"], instant.astimezone(UTC).isoformat())
        db.execute(
            "INSERT OR IGNORE INTO notification_jobs VALUES (?,?,?,?,?,?,?,?)",
            (
                ident,
                sid,
                p["plan_id"],
                p["plan_version"],
                instant.astimezone(UTC).isoformat(),
                (instant + timedelta(hours=2)).astimezone(UTC).isoformat(),
                "PENDING",
                now(),
            ),
        )
        self.effect(
            db,
            sid,
            ident,
            "SCHEDULE_NOTIFICATION",
            {"notification_id": ident, "due_at": instant.isoformat()},
            p,
        )
