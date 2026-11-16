"""API orchestration, durable request journal and deterministic interaction services."""

import asyncio
import hashlib
import json
from collections import defaultdict
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from langchain_core.messages import HumanMessage
from langgraph.types import Command

from .agent.graph import build_graph
from .agent.orchestration import build_preparation
from .agent.safety import SUPPORT_COPY, safety_reason
from .agent.state import RunContext
from .agent.subgraphs import AGENT_ROLES, build_agent
from .db import dump, now
from .errors import DomainError
from .store import Store, stable, uid

GRAPH_INTENTS = {
    "intake": "INTAKE",
    "daily": "DAILY",
    "adjustments": "ADJUST",
    "reviews": "REVIEW",
    "chat": "CHAT",
    "visits": "RETURN",
    "weekly": "WEEKLY_SUMMARY",
}


class WorkflowService:
    def __init__(self, db, saver, provider, mode):
        self.db, self.saver, self.provider = db, saver, provider
        self.store = Store(db, mode)
        self.agents = {name: build_agent(name) for name in AGENT_ROLES}
        self.preparation = build_preparation()
        self.graph = build_graph(saver)
        self.locks = defaultdict(asyncio.Lock)
        self.request_locks = defaultdict(asyncio.Lock)

    def config(self, thread):
        return {"configurable": {"thread_id": thread, "checkpoint_ns": ""}, "recursion_limit": 48}

    def enter_support(self, sid, reason):
        """Shared deterministic path for app, device and in-flight graph checks."""
        self.store.support(sid, reason)

    async def handle(self, sid, endpoint, payload):
        rid = str(payload.get("request_id") or payload.get("event_id"))
        fingerprint = hashlib.sha256(
            dump({"method": "POST", "path": endpoint, "body": payload}).encode()
        ).hexdigest()
        async with self.request_locks[(sid, rid)]:
            journal = self.db.one(
                "SELECT * FROM request_journal WHERE session_id=? AND request_id=?", (sid, rid)
            )
            if journal and journal["fingerprint"] != fingerprint:
                raise DomainError("REQUEST_ID_REUSED", "이 요청 번호는 다른 입력에 사용되었어요.")
            if journal and journal["response_json"]:
                original = json.loads(journal["response_json"])
                result = self.store.view(sid)
                result["operation"] = {
                    **(original.get("operation") or {"request_id": rid, "status": "APPLIED"}),
                    "replayed": True,
                }
                return result
            if not journal:
                pid = uid()
                thread = (
                    f"ba:{sid}:plan:{pid}:g1"
                    if endpoint in {"intake", "adjustments", "reviews", "visits", "weekly"}
                    else f"ba:{sid}:op:{rid}:g1"
                )
                with self.db.tx() as db:
                    db.execute(
                        "INSERT INTO request_journal(session_id,request_id,fingerprint,thread_id,plan_id) VALUES (?,?,?,?,?)",
                        (sid, rid, fingerprint, thread, pid),
                    )
                journal = self.db.one(
                    "SELECT * FROM request_journal WHERE session_id=? AND request_id=?", (sid, rid)
                )
            reason = safety_reason(payload)
            try:
                async with asyncio.timeout(35):
                    if endpoint == "support/resume":
                        # A fresh request can enter the guard while ordinary work is held.
                        if reason:
                            await self.run_graph(sid, "SUPPORT_RESUME", payload, journal)
                        else:
                            async with self.locks[sid]:
                                await self.run_graph(sid, "SUPPORT_RESUME", payload, journal)
                    elif reason:
                        # No normal graph lock is held while committing urgent support.
                        self.enter_support(sid, reason)
                        if endpoint == "assessments":
                            self.direct(sid, endpoint, payload, rid)
                    elif self.store.session(sid)["support_hold"] and endpoint not in {
                        "preferences",
                        "records",
                        "checkins",
                        "assessments",
                    }:
                        if endpoint == "events":
                            with self.db.tx() as db:
                                db.execute(
                                    "INSERT OR IGNORE INTO device_events VALUES (?,?,?,?,?)",
                                    (rid, sid, dump(payload), "HELD", now()),
                                )
                    elif endpoint == "checkins" and payload.get("suggest_activity"):
                        self.direct(sid, endpoint, payload, rid)
                        async with self.locks[sid]:
                            await self.run_graph(sid, "DAILY", payload, journal)
                    elif endpoint in GRAPH_INTENTS or endpoint == "decisions":
                        if endpoint == "chat" or (
                            endpoint == "weekly" and payload["action"] == "summary"
                        ):
                            await self.graph_request(sid, endpoint, payload, journal)
                        else:
                            async with self.locks[sid]:
                                await self.graph_request(sid, endpoint, payload, journal)
                    else:
                        self.direct(sid, endpoint, payload, rid)
            except TimeoutError as exc:
                raise DomainError(
                    "REQUEST_TIMEOUT", "처리가 지연됐어요. 같은 요청으로 다시 시도해 주세요.", 504
                ) from exc
            result = self.store.view(sid)
            event = (
                self.db.one(
                    "SELECT resolution FROM device_events WHERE session_id=? AND id=?", (sid, rid)
                )
                if endpoint == "events"
                else None
            )
            status = (
                event["resolution"]
                if event and event["resolution"] in {"DUPLICATE", "NEEDS_CONFIRMATION", "HELD"}
                else "APPLIED"
            )
            if (
                result["support_hold"]
                and (not reason or endpoint == "support/resume")
                and endpoint not in {"preferences", "records", "checkins", "assessments"}
            ):
                status = "HELD"
            result["operation"] = {"request_id": rid, "status": status, "replayed": False}
            with self.db.tx() as db:
                db.execute(
                    "UPDATE request_journal SET status='DONE',response_json=? WHERE session_id=? AND request_id=?",
                    (dump(result), sid, rid),
                )
            return result

    async def run_graph(self, sid, intent, payload, journal):
        ctx = RunContext(
            self,
            sid,
            journal["request_id"],
            payload,
            intent,
            journal["thread_id"],
            journal["plan_id"],
        )
        config = self.config(ctx.thread_id)
        snapshot = await self.graph.aget_state(config)
        if snapshot.values and snapshot.next:
            # Retry from a checkpointed error, or preserve an existing approval wait.
            if any(t.interrupts for t in snapshot.tasks):
                return snapshot.values
            return await self.graph.ainvoke(None, config, context=ctx, durability="sync")
        if snapshot.values and not snapshot.next:
            return snapshot.values
        state = {
            "schema_version": 1,
            "session_id": sid,
            "workflow_id": ctx.thread_id,
            "request": {
                "operation_id": ctx.request_id,
                "intent": intent,
                "payload": payload,
                "new_plan_id": ctx.new_plan_id,
            },
            "context": self.store.context(sid),
            "messages": [HumanMessage(content=payload["message"], id=ctx.request_id + ":user")]
            if intent in {"CHAT", "SUPPORT_RESUME"}
            else [],
            "decision": None,
            "draft_ref": None,
            "next_action": "KEEP",
            "committed_operation_ids": [],
            "response_message": "",
            "error_code": None,
            "agent_results": {},
        }
        return await self.graph.ainvoke(state, config, context=ctx, durability="sync")

    async def graph_request(self, sid, endpoint, payload, journal):
        if self.store.session(sid)["support_hold"]:
            return
        rid = journal["request_id"]
        if endpoint == "decisions":
            # The approval transaction may have succeeded just before a process stopped.
            done = self.db.one(
                "SELECT result_json FROM applied_operations WHERE session_id=? AND operation_key=?",
                (sid, "approve:" + rid),
            )
            if done:
                return
            finished = self.db.one(
                "SELECT result_json FROM applied_operations WHERE session_id=? AND operation_key=?",
                (sid, "finish:" + rid),
            )
            if finished:
                return
            revised = self.db.one(
                "SELECT result_json FROM applied_operations WHERE session_id=? AND operation_key=?",
                (sid, "draft:" + rid),
            )
            if revised:
                latest_ref = json.loads(revised["result_json"])
                p = self.store.require_plan(sid, latest_ref, statuses={"DRAFT"})
                old = self.db.one("SELECT thread_id FROM plans WHERE plan_id=?", (p["plan_id"],))
                snap = await self.graph.aget_state(self.config(old["thread_id"]))
                waits = [i for t in snap.tasks for i in t.interrupts]
                if not waits or waits[0].value.get("plan_version") != p["plan_version"]:
                    thread = f"ba:{sid}:plan:{p['plan_id']}:g{uid()}"
                    with self.db.tx() as db:
                        db.execute(
                            "UPDATE plans SET thread_id=? WHERE plan_id=?", (thread, p["plan_id"])
                        )
                    await self.run_graph(
                        sid,
                        "RECOVER_DRAFT",
                        latest_ref,
                        {**journal, "thread_id": thread, "plan_id": p["plan_id"]},
                    )
                return
            p = self.store.require_plan(sid, payload, statuses={"DRAFT"})
            row = self.db.one(
                "SELECT thread_id FROM plans WHERE plan_id=? AND session_id=?", (p["plan_id"], sid)
            )
            thread = row["thread_id"]
            config = self.config(thread)
            snapshot = await self.graph.aget_state(config)
            interrupts = [i for t in snapshot.tasks for i in t.interrupts]
            if not interrupts:
                # DB committed DRAFT before its graph checkpoint: restore a confirmation-only thread.
                thread = f"ba:{sid}:plan:{p['plan_id']}:g{uid()}"
                with self.db.tx() as db:
                    db.execute(
                        "UPDATE plans SET thread_id=? WHERE plan_id=?", (thread, p["plan_id"])
                    )
                recovery = {**journal, "thread_id": thread, "plan_id": p["plan_id"]}
                await self.run_graph(sid, "RECOVER_DRAFT", payload, recovery)
                config = self.config(thread)
                snapshot = await self.graph.aget_state(config)
                interrupts = [i for t in snapshot.tasks for i in t.interrupts]
            if len(interrupts) != 1 or any(
                interrupts[0].value[k] != payload[k] for k in ("plan_id", "plan_version")
            ):
                raise DomainError("STALE_CONFIRMATION", "확인 중인 활동 카드가 바뀌었어요.")
            ctx = RunContext(self, sid, rid, payload, "DECISION", thread, journal["plan_id"])
            await self.graph.ainvoke(
                Command(resume={interrupts[0].id: payload}), config, context=ctx, durability="sync"
            )
            return
        intent = GRAPH_INTENTS[endpoint]
        if endpoint == "intake":
            with self.db.tx() as db:
                if not self.store.applied(sid, "profile:" + rid, db):
                    s = self.store.session(sid, db)
                    if s["current_plan_id"]:
                        raise DomainError("PROFILE_EXISTS", "현재 활동을 먼저 확인해 주세요.")
                    db.execute(
                        "UPDATE sessions SET profile_json=?,context_revision=context_revision+1 WHERE session_id=?",
                        (dump(payload["profile"]), sid),
                    )
                    self.store.mark(sid, "profile:" + rid, {"ok": True}, db)
        if endpoint == "adjustments" and payload.get("scope") == "day":
            c = self.store.context(sid)
            if c["active_plan"] or (c["plan"] and c["plan"]["status"] == "DRAFT"):
                raise DomainError("PLAN_TARGET_REQUIRED", "현재 활동을 선택해 조정해 주세요.")
        elif endpoint in {"adjustments", "reviews"}:
            self.store.require_plan(
                sid,
                payload,
                statuses={"CONFIRMED", "COMPLETED", "PARTIAL", "NOT_COMPLETED", "PAUSED"},
            )
        if endpoint == "visits":
            if payload["choice"] == "rest":
                ctx = RunContext(
                    self, sid, rid, payload, intent, journal["thread_id"], journal["plan_id"]
                )
                self.pause(ctx)
                return
            with self.db.tx() as db:
                db.execute(
                    "UPDATE preferences SET resting=0,last_seen=? WHERE session_id=?", (now(), sid)
                )
        if endpoint == "weekly" and payload["action"] != "summary":
            intent = "WEEKLY_ACTION"
        await self.run_graph(sid, intent, payload, journal)

    def pause(self, ctx):
        with self.db.tx() as db:
            key = "pause:" + ctx.request_id
            if self.store.applied(ctx.session_id, key, db):
                return
            if self.store.session(ctx.session_id, db)["support_hold"]:
                return
            if ctx.payload.get("plan_id"):
                self.store.require_plan(ctx.session_id, ctx.payload, db)
            db.execute(
                "UPDATE preferences SET resting=1,barrier_plan_id=NULL WHERE session_id=?",
                (ctx.session_id,),
            )
            db.execute(
                "UPDATE approvals SET ended_at=? WHERE ended_at IS NULL AND plan_id IN (SELECT plan_id FROM plans WHERE session_id=? AND status='CONFIRMED')",
                (now(), ctx.session_id),
            )
            self.store.cancel_notifications(db, ctx.session_id, key)
            db.execute(
                "UPDATE plans SET status='PAUSED' WHERE session_id=? AND status='CONFIRMED'",
                (ctx.session_id,),
            )
            db.execute(
                "UPDATE sessions SET active_plan_id=NULL,context_revision=context_revision+1,message=? WHERE session_id=?",
                ("오늘은 쉬어가도 괜찮아요. 남겨둔 성장은 그대로예요.", ctx.session_id),
            )
            db.execute(
                "UPDATE notification_jobs SET status='CANCELLED' WHERE session_id=? AND status='PENDING'",
                (ctx.session_id,),
            )
            self.store.mark(ctx.session_id, key, {"ok": True}, db)

    def direct(self, sid, endpoint, payload, rid):
        with self.db.tx() as db:
            key = "direct:" + rid
            if self.store.applied(sid, key, db):
                return
            s = self.store.session(sid, db)
            message = None
            if endpoint == "events":
                self.event(db, sid, payload, s)
            elif endpoint == "preferences":
                settings = payload["settings"]
                try:
                    ZoneInfo(settings["timezone"])
                except ZoneInfoNotFoundError as exc:
                    raise DomainError("TIMEZONE", "올바른 시간대를 선택해 주세요.", 422) from exc
                db.execute(
                    "UPDATE preferences SET settings_json=? WHERE session_id=?",
                    (dump(settings), sid),
                )
                db.execute(
                    "UPDATE sessions SET context_revision=context_revision+1 WHERE session_id=?",
                    (sid,),
                )
                if not settings["notification_enabled"]:
                    db.execute(
                        "UPDATE notification_jobs SET status='CANCELLED' WHERE session_id=? AND status='PENDING'",
                        (sid,),
                    )
                    db.execute(
                        "UPDATE effects SET status='CANCELLED' WHERE session_id=? AND kind='SCHEDULE_NOTIFICATION' AND status='PENDING'",
                        (sid,),
                    )
                    self.store.cancel_notifications(db, sid, key)
                message = "설정을 저장했어요."
            elif endpoint == "checkins":
                settings = json.loads(
                    db.execute(
                        "SELECT settings_json FROM preferences WHERE session_id=?", (sid,)
                    ).fetchone()[0]
                )
                instant = (
                    datetime.fromisoformat(payload["occurred_at"])
                    if payload.get("occurred_at")
                    else datetime.now(UTC)
                )
                if instant.tzinfo is None or instant > datetime.now(UTC) + timedelta(minutes=5):
                    raise DomainError("EVENT_TIME", "입력 시각을 확인해 주세요.", 422)
                date = instant.astimezone(ZoneInfo(settings["timezone"])).date().isoformat()
                db.execute(
                    "INSERT INTO checkins VALUES (?,?,?,?,?,?,?)",
                    (
                        rid,
                        sid,
                        date,
                        payload.get("energy"),
                        payload.get("mood"),
                        payload.get("note", ""),
                        instant.astimezone(UTC).isoformat(),
                    ),
                )
                db.execute(
                    "UPDATE sessions SET context_revision=context_revision+1 WHERE session_id=?",
                    (sid,),
                )
                message = "오늘의 여건을 남겼어요."
            elif endpoint == "assessments":
                db.execute(
                    "INSERT INTO assessments VALUES (?,?,?,?,?,?)",
                    (
                        rid,
                        sid,
                        dump(payload["answers"]),
                        sum(payload["answers"]),
                        payload["answers"][8],
                        now(),
                    ),
                )
                message = "응답을 기록했어요."
            elif endpoint == "records":
                r = db.execute(
                    "SELECT * FROM activity_logs WHERE session_id=? AND event_id=?",
                    (sid, payload["event_id"]),
                ).fetchone()
                if not r:
                    raise DomainError("RECORD_NOT_FOUND", "기록을 찾을 수 없어요.", 404)
                db.execute(
                    "INSERT INTO record_edits VALUES (?,?,?,?,?)",
                    (rid, payload["event_id"], dump(dict(r)), dump(payload), now()),
                )
                db.execute(
                    "UPDATE activity_logs SET outcome=? WHERE event_id=?",
                    (payload["outcome"], payload["event_id"]),
                )
                db.execute(
                    "UPDATE plans SET status=? WHERE plan_id=?", (payload["outcome"], r["plan_id"])
                )
                db.execute(
                    "INSERT OR REPLACE INTO record_details VALUES (?,?)",
                    (payload["event_id"], dump(payload["details"])),
                )
                db.execute(
                    "UPDATE sessions SET context_revision=context_revision+1 WHERE session_id=?",
                    (sid,),
                )
                # Existing growth remains intact after retrospective corrections.
                message = "경험을 수정했어요. 성장 기록은 그대로 유지돼요."
            elif endpoint == "schedules":
                if s["support_hold"]:
                    raise DomainError("SUPPORT_HOLD", SUPPORT_COPY)
                p = self.store.require_plan(sid, payload, db, {"CONFIRMED"})
                self.store.schedule(db, sid, p, datetime.fromisoformat(payload["scheduled_at"]))
                message = "선택한 시각에 알려드릴게요."
            elif endpoint == "notification-acks":
                r = db.execute(
                    "SELECT * FROM notification_jobs WHERE session_id=? AND id=?",
                    (sid, payload["notification_id"]),
                ).fetchone()
                if not r:
                    raise DomainError("NOTIFICATION_NOT_FOUND", "알림을 찾을 수 없어요.", 404)
                if not s["support_hold"] and r["status"] == "PENDING":
                    db.execute(
                        "UPDATE notification_jobs SET status='ACKNOWLEDGED' WHERE id=?", (r["id"],)
                    )
            else:
                raise DomainError("UNKNOWN_OPERATION", "요청 종류를 확인해 주세요.", 422)
            if message and not s["support_hold"]:
                db.execute("UPDATE sessions SET message=? WHERE session_id=?", (message, sid))
            self.store.mark(sid, key, {"ok": True}, db)

    def event(self, db, sid, payload, session):
        kind = payload["kind"]
        resolution = "PET"
        if session["support_hold"]:
            resolution = "HELD"
        elif kind == "complete":
            p = self.store.plan(sid, payload.get("plan_id"), db)
            matching = p and p["plan_version"] == payload.get("plan_version")
            approval = (
                db.execute(
                    "SELECT * FROM approvals WHERE plan_id=? AND version=?",
                    (payload.get("plan_id"), payload.get("plan_version")),
                ).fetchone()
                if matching
                else None
            )
            existing = db.execute(
                "SELECT event_id FROM activity_logs WHERE session_id=? AND plan_id=? AND plan_version=?",
                (sid, payload.get("plan_id"), payload.get("plan_version")),
            ).fetchone()
            occurred = (
                datetime.fromisoformat(payload["occurred_at"])
                if payload.get("occurred_at")
                else datetime.now(UTC)
            )
            timely = occurred.tzinfo is not None and occurred <= datetime.now(UTC) + timedelta(
                minutes=5
            )
            approved_then = (
                approval
                and timely
                and occurred >= datetime.fromisoformat(approval["created_at"])
                and (
                    not approval["ended_at"]
                    or (
                        payload.get("occurred_at")
                        and occurred <= datetime.fromisoformat(approval["ended_at"])
                    )
                )
            )
            if matching and existing:
                resolution = "DUPLICATE"
            elif not approved_then:
                resolution = "NEEDS_CONFIRMATION"
                db.execute(
                    "UPDATE sessions SET message=? WHERE session_id=?",
                    ("기록할 활동과 입력 시각을 확인해 주세요.", sid),
                )
            else:
                db.execute(
                    "INSERT INTO activity_logs(event_id,session_id,plan_id,plan_version,title,outcome,source,created_at,received_at) VALUES (?,?,?,?,?,'COMPLETED',?,?,?)",
                    (
                        payload["event_id"],
                        sid,
                        p["plan_id"],
                        p["plan_version"],
                        p["title"],
                        payload["source"],
                        occurred.astimezone(UTC).isoformat(),
                        now(),
                    ),
                )
                db.execute("UPDATE plans SET status='COMPLETED' WHERE plan_id=?", (p["plan_id"],))
                db.execute("INSERT OR IGNORE INTO growth_records VALUES (?,?)", (p["plan_id"], sid))
                db.execute(
                    "UPDATE sessions SET active_plan_id=CASE WHEN active_plan_id=? THEN NULL ELSE active_plan_id END,context_revision=context_revision+1,message=? WHERE session_id=?",
                    (p["plan_id"], "작은 행동을 남겼어요. 어떤 경험이었는지 골라볼까요?", sid),
                )
                self.store.cancel_notifications(db, sid, "complete:" + p["plan_id"], p["plan_id"])
                # Reconciled old events update history without replaying a stale celebration.
                if (
                    datetime.now(UTC) - occurred < timedelta(minutes=5)
                    and session["active_plan_id"] == p["plan_id"]
                ):
                    self.store.effect(
                        db,
                        sid,
                        "complete:" + p["plan_id"],
                        "COMPLETION_FEEDBACK",
                        {"pet": "gentle_nod", "led": "soft", "vibration": "short"},
                        p,
                    )
                resolution = "RECORDED"
        elif kind == "skip":
            p = self.store.plan(sid, payload.get("plan_id"), db)
            if payload.get("plan_id") and (
                not p or p["plan_version"] != payload.get("plan_version")
            ):
                resolution = "NEEDS_CONFIRMATION"
            else:
                resolution = "SKIP"
                db.execute(
                    "UPDATE preferences SET barrier_plan_id=? WHERE session_id=?",
                    (p["plan_id"] if p else None, sid),
                )
                db.execute(
                    "UPDATE sessions SET message=? WHERE session_id=?",
                    ("쉬기, 더 작게, 다른 활동 중에서 골라볼까요?", sid),
                )
        elif kind == "pet":
            db.execute(
                "UPDATE sessions SET message=? WHERE session_id=?", ("여기 함께 있어요.", sid)
            )
            self.store.effect(db, sid, payload["event_id"], "PET_REACTION", {"pet": "rest"})
        db.execute(
            "INSERT OR IGNORE INTO device_events VALUES (?,?,?,?,?)",
            (payload["event_id"], sid, dump(payload), resolution, now()),
        )

    def effects(self, sid):
        with self.db.tx() as db:
            s = self.store.session(sid, db)
            result = []
            rows = db.execute(
                "SELECT * FROM effects WHERE session_id=? AND status='PENDING' ORDER BY created_at",
                (sid,),
            ).fetchall()
            for r in rows:
                if r["kind"] not in {"DEVICE_OFF", "CANCEL_NOTIFICATIONS"} and (
                    s["support_hold"] or r["epoch"] != s["epoch"]
                ):
                    db.execute(
                        "UPDATE effects SET status='HELD' WHERE effect_id=?", (r["effect_id"],)
                    )
                    continue
                if r["expires_at"] and datetime.fromisoformat(r["expires_at"]) <= datetime.now(UTC):
                    db.execute(
                        "UPDATE effects SET status='EXPIRED' WHERE effect_id=?", (r["effect_id"],)
                    )
                    continue
                if r["kind"] == "PLAN_CONFIRMED":
                    plan = self.store.plan(sid, r["plan_id"], db)
                    if (
                        not plan
                        or plan["status"] != "CONFIRMED"
                        or s["active_plan_id"] != r["plan_id"]
                    ):
                        db.execute(
                            "UPDATE effects SET status='CANCELLED' WHERE effect_id=?",
                            (r["effect_id"],),
                        )
                        continue
                if r["kind"] == "SCHEDULE_NOTIFICATION":
                    payload = json.loads(r["payload_json"])
                    job = db.execute(
                        "SELECT status,expires_at FROM notification_jobs WHERE id=?",
                        (payload["notification_id"],),
                    ).fetchone()
                    if (
                        not job
                        or job["status"] != "PENDING"
                        or datetime.fromisoformat(job["expires_at"]) < datetime.now(UTC)
                    ):
                        db.execute(
                            "UPDATE effects SET status='CANCELLED' WHERE effect_id=?",
                            (r["effect_id"],),
                        )
                        continue
                result.append(
                    {
                        "effect_id": r["effect_id"],
                        "kind": r["kind"],
                        "target": r["target"],
                        "plan_id": r["plan_id"],
                        "plan_version": r["plan_version"],
                        "expires_at": r["expires_at"],
                        "policy_version": r["policy_version"],
                        "payload": json.loads(r["payload_json"]),
                        "safety_epoch": r["epoch"],
                    }
                )
            return {
                "effects": result,
                "safety_epoch": s["epoch"],
                "support_hold": bool(s["support_hold"]),
            }

    def acknowledge_effect(self, sid, effect_id, payload):
        # Refresh expiry and safety before accepting delayed execution receipts.
        self.effects(sid)
        fingerprint = dump({"effect_id": effect_id, **payload})
        rid = str(payload.get("request_id") or stable(sid, effect_id, "legacy-ack"))
        with self.db.tx() as db:
            prior = db.execute(
                "SELECT * FROM effect_receipts WHERE session_id=? AND request_id=?", (sid, rid)
            ).fetchone()
            if prior:
                if prior["fingerprint"] != fingerprint:
                    raise DomainError("REQUEST_ID_REUSED", "같은 실행 확인 번호의 내용이 달라요.")
                return json.loads(prior["result_json"])
            row = db.execute(
                "SELECT * FROM effects WHERE session_id=? AND effect_id=?", (sid, effect_id)
            ).fetchone()
            if not row:
                raise DomainError("EFFECT_NOT_FOUND", "출력 명령을 찾을 수 없어요.", 404)
            status = row["status"]
            if status == "PENDING":
                status = (
                    "ACKNOWLEDGED"
                    if payload["status"] == "SUCCEEDED"
                    else "PENDING"
                    if payload["status"] == "FAILED" and payload["retryable"]
                    else payload["status"]
                )
                db.execute(
                    "UPDATE effects SET status=?,last_result=?,retryable=? WHERE effect_id=?",
                    (status, dump(payload), int(payload["retryable"]), effect_id),
                )
            result = {"ok": True, "status": status}
            db.execute(
                "INSERT INTO effect_receipts VALUES (?,?,?,?,?)",
                (sid, rid, effect_id, fingerprint, dump(result)),
            )
            return result

    async def delete_session(self, sid):
        async with self.locks[sid]:
            threads = {
                r["thread_id"]
                for r in self.db.rows(
                    "SELECT thread_id FROM request_journal WHERE session_id=?", (sid,)
                )
            }
            threads.update(
                r["thread_id"]
                for r in self.db.rows("SELECT thread_id FROM plans WHERE session_id=?", (sid,))
            )
            for thread in threads:
                await self.saver.adelete_thread(thread)
            with self.db.tx() as db:
                for table in ["record_edits", "record_details"]:
                    db.execute(
                        f"DELETE FROM {table} WHERE event_id IN (SELECT event_id FROM activity_logs WHERE session_id=?)",
                        (sid,),
                    )
                for table in ["plan_revisions", "plan_links", "approvals"]:
                    db.execute(
                        f"DELETE FROM {table} WHERE plan_id IN (SELECT plan_id FROM plans WHERE session_id=?)",
                        (sid,),
                    )
                for table in [
                    "activity_logs",
                    "growth_records",
                    "outbox",
                    "handled_requests",
                    "traces",
                    "preferences",
                    "checkins",
                    "assessments",
                    "conversations",
                    "notification_jobs",
                    "device_events",
                    "request_journal",
                    "applied_operations",
                    "model_outputs",
                    "guidance",
                    "effect_receipts",
                    "effects",
                    "plans",
                ]:
                    db.execute(f"DELETE FROM {table} WHERE session_id=?", (sid,))
                db.execute("DELETE FROM sessions WHERE session_id=?", (sid,))
