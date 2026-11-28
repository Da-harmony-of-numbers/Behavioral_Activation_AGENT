"""Authenticated adapter for the goal graph and the retained common server.

goals.db owns goal records; app.db owns sessions and output commands. Checkpoints
are separate. Stable request/effect keys make retry across these stores safe.
"""

import asyncio
import hashlib
import json
from collections import defaultdict
from datetime import UTC, datetime, timedelta

from goal_workflow import earth, world
from goal_workflow.graph import GoalWorkflow
from goal_workflow.providers import DemoRoles
from goal_workflow.store import Conflict, SQLiteStore, encode

from .safety import CLINICAL_SUPPORT, safety_reason


class HostedGoalStore(SQLiteStore):
    def __init__(self, path, common):
        super().__init__(path)
        self.common = common
        self.db.executescript("""
        CREATE TABLE IF NOT EXISTS host_threads(thread TEXT PRIMARY KEY, user TEXT, epoch INTEGER);
        CREATE TABLE IF NOT EXISTS host_requests(user TEXT, id TEXT, fingerprint TEXT,
          epoch INTEGER, before_interrupt TEXT, response TEXT, PRIMARY KEY(user,id));
        CREATE TABLE IF NOT EXISTS host_views(user TEXT PRIMARY KEY, thread TEXT);
        """)

        self._migrate_thread_epochs()
        self.db.execute(
            "CREATE TABLE IF NOT EXISTS support_reviews(user TEXT, epoch INTEGER, context_revision INTEGER, assessment TEXT, returned INTEGER NOT NULL DEFAULT 0, reference TEXT NOT NULL, PRIMARY KEY(user,epoch))"
        )
        self.db.execute(
            "CREATE TABLE IF NOT EXISTS readiness_acks(user TEXT PRIMARY KEY, assessment TEXT NOT NULL)"
        )

    def _migrate_thread_epochs(self):
        # goals.db has its own schema version. Expire incompatible checkpoints once,
        # retaining confirmed plans, activity records and valid Main Workflow threads.
        with self.tx() as db:
            if db.execute("PRAGMA user_version").fetchone()[0] >= 1:
                return
            columns = {r["name"] for r in db.execute("PRAGMA table_info(host_threads)")}
            version_filter = "revision < 2 AND " if "revision" in columns else ""
            db.execute(
                "UPDATE host_threads SET epoch=-1 WHERE "
                + version_filter
                + """EXISTS (
                    SELECT 1 FROM threads t WHERE t.id=host_threads.thread AND t.user=host_threads.user
                    AND COALESCE(json_extract(t.input,'$.intent'),'') NOT IN
                        ('HABIT','HABIT_SETUP','HABIT_CHAT','HABIT_REVIEW')
                )"""
            )
            if "revision" in columns:
                db.execute("ALTER TABLE host_threads DROP COLUMN revision")
            db.execute("PRAGMA user_version=1")

    def latest_screen(self, user):
        return self.common.db.one(
            "SELECT id,total,item9 FROM assessments WHERE session_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1",
            (user,),
        )

    def readiness_status(self, user):
        screen = self.latest_screen(user)
        if screen is None:
            return "missing"
        if (
            screen["item9"] > 0
            and not self.db.execute(
                "SELECT 1 FROM support_reviews WHERE user=? AND assessment=? AND returned=1",
                (user, screen["id"]),
            ).fetchone()
        ):
            return "concern"
        ack = self.db.execute(
            "SELECT assessment FROM readiness_acks WHERE user=?", (user,)
        ).fetchone()
        if ack and ack[0] == screen["id"]:
            return "ready_light" if screen["total"] >= 20 else "ready"
        return "high" if screen["total"] >= 20 else "check"

    def confirm_readiness(self, user, status):
        screen = self.latest_screen(user)
        if not screen or self.readiness_status(user) != status:
            return False
        with self.tx() as db:
            db.execute("INSERT OR REPLACE INTO readiness_acks VALUES(?,?)", (user, screen["id"]))
        return True

    def supported(self, user):
        return bool(self.common.store.session(user)["support_hold"])

    def enter_support(self, user, reason="goal_input"):
        self.common.enter_support(user, reason)
        super().enter_support(user)

    def claim(self, user, thread, request):
        fresh = super().claim(user, thread, request)
        epoch = self.common.store.session(user)["epoch"]
        with self.tx() as db:
            db.execute(
                "INSERT OR IGNORE INTO host_threads(thread,user,epoch) VALUES(?,?,?)",
                (thread, user, epoch),
            )
        self.own(user, thread)
        return fresh

    def own(self, user, thread):
        super().own(user, thread)
        row = self.db.execute("SELECT epoch FROM host_threads WHERE thread=?", (thread,)).fetchone()
        if (
            not row
            or row[0] < 0
            or (row[0] != self.common.store.session(user)["epoch"] and not self.supported(user))
        ):
            raise Conflict("WORKFLOW_EXPIRED")

    def commit(self, user, thread, draft):
        if self.supported(user):
            raise Conflict("SUPPORT_HOLD")
        self.own(user, thread)
        return super().commit(user, thread, draft)


class GoalService:
    def __init__(self, directory, common, saver, roles=None):
        self.common = common
        self.store = HostedGoalStore(directory / "goals.db", common)
        self.main_workflow = GoalWorkflow(
            self.store, saver, roles or DemoRoles(), safety_check=safety_reason
        )
        self.saver = saver
        self.locks = defaultdict(asyncio.Lock)

    def begin_earth(self, sid):
        zone = self.common.store.context(sid)["settings"]["timezone"]
        with self.store.tx() as db:
            earth.begin(db, sid, zone)

    async def state(self, sid):
        result = self.common.store.view(sid)
        s = self.common.store.session(sid)
        row = self.store.db.execute("SELECT thread FROM host_views WHERE user=?", (sid,)).fetchone()
        run, request = None, None
        if row:
            try:
                run = await self.main_workflow.view(sid, row[0])
                saved = self.store.db.execute(
                    "SELECT input FROM threads WHERE id=? AND user=?", (row[0], sid)
                ).fetchone()
                request = json.loads(saved[0]) if saved else None
            except Conflict as exc:
                if str(exc) != "WORKFLOW_EXPIRED":
                    raise
        plans = [
            {**json.loads(p["body"]), "retired_at": p["retired_at"]}
            for p in self.store.db.execute(
                "SELECT * FROM drafts WHERE user=? AND status='CONFIRMED' ORDER BY approved_at DESC",
                (sid,),
            )
        ]
        completions = [
            dict(r)
            for r in self.store.db.execute(
                "SELECT plan,step,occurred_at FROM completions WHERE user=? ORDER BY occurred_at DESC",
                (sid,),
            )
        ]
        next_step = None
        if completions and not s["support_hold"]:
            last_plan = completions[0]["plan"]
            plan = next((p for p in plans if p["id"] == last_plan and not p["retired_at"]), None)
            finished = {r["step"] for r in completions if r["plan"] == last_plan}
            if plan:
                next_step = next(
                    (
                        {"plan_id": last_plan, "step": step}
                        for step in plan["steps"]
                        if step["id"] not in finished
                    ),
                    None,
                )
        result["goal_workspace"] = {
            "run": run,
            "readiness_complete": self.store.readiness_status(sid) in {"ready", "ready_light"},
            "next_step": next_step,
            "habit": {k: habit[k] for k in ("id", "title", "minutes")}
            if (habit := self.store.habit(sid))
            else None,
            "request": request,
            "plans": plans,
            "busy_windows": [
                dict(r)
                for r in self.store.db.execute(
                    "SELECT start,end FROM events WHERE user=? AND active=1 AND plan IS NULL "
                    "ORDER BY start",
                    (sid,),
                )
            ],
            "rewards": self.store.history(sid),
            "world": world.snapshot(self.store.db, sid),
            "earth": earth.snapshot(self.store.db, sid),
            "completions": completions,
            "support_epoch": s["epoch"],
            "provider": "demo" if isinstance(self.main_workflow.roles, DemoRoles) else "model",
        }
        return result

    def _remember_thread(self, sid, thread):
        with self.store.tx() as db:
            db.execute("INSERT OR REPLACE INTO host_views VALUES(?,?)", (sid, thread))

    async def handle(self, sid, action, payload):
        rid = str(payload.get("request_id") or payload.get("event_id"))
        fingerprint = encode([action, payload])
        async with self.locks[sid]:
            prior = self.store.db.execute(
                "SELECT * FROM host_requests WHERE user=? AND id=?", (sid, rid)
            ).fetchone()
            if prior and prior["fingerprint"] != fingerprint:
                raise Conflict("REQUEST_ID_REUSED")
            if prior and prior["response"]:
                result = await self.state(sid)
                result["operation"] = {"request_id": rid, "status": "APPLIED", "replayed": True}
                return result
            self.store.ensure(sid)
            s = self.common.store.session(sid)
            if action == "return":
                with self.common.db.tx() as db:
                    applied = self.common.store.applied(sid, "goal-return:" + rid, db)
                if applied:
                    with self.store.tx() as db:
                        db.execute(
                            "UPDATE host_requests SET response=? WHERE user=? AND id=?",
                            (encode({"done": True}), sid, rid),
                        )
                    result = await self.state(sid)
                    result["operation"] = {"request_id": rid, "status": "APPLIED", "replayed": True}
                    return result
            if prior and prior["epoch"] != s["epoch"]:
                raise Conflict("REQUEST_EXPIRED")
            if not prior:
                with self.store.tx() as db:
                    db.execute(
                        "INSERT INTO host_requests VALUES(?,?,?,?,NULL,NULL)",
                        (sid, rid, fingerprint, s["epoch"]),
                    )
            reason = safety_reason(payload)
            if reason or (action == "start" and payload["intent"] == "SUPPORT"):
                self.store.enter_support(sid, reason or "goal_input")
            elif action == "return":
                if payload["support_epoch"] != s["epoch"]:
                    raise Conflict("STALE_SUPPORT_STATE")
                if s["support_hold"] and s["support_reason"] in CLINICAL_SUPPORT:
                    review = self.store.db.execute(
                        "SELECT 1 FROM support_reviews WHERE user=? AND epoch=? AND context_revision=?",
                        (sid, s["epoch"], s["context_revision"]),
                    ).fetchone()
                    if not review:
                        raise Conflict("FOLLOW_UP_REQUIRED")
                    with self.store.tx() as db:
                        db.execute("DELETE FROM readiness_acks WHERE user=?", (sid,))
                        db.execute(
                            "UPDATE support_reviews SET returned=1 WHERE user=? AND epoch=?",
                            (sid, s["epoch"]),
                        )
                # Support epoch invalidates pre-support runs. A return always starts fresh.
                with self.common.db.tx() as db:
                    db.execute(
                        "UPDATE sessions SET support_hold=0,support_reason=NULL,epoch=epoch+1,context_revision=context_revision+1,message=? WHERE session_id=?",
                        ("현재 여건에서 다시 시작해 볼까요?", sid),
                    )
                    self.common.store.mark(sid, "goal-return:" + rid, {"returned": True}, db)
                self.store.resume_support(sid)
                self.store.db.execute("DELETE FROM host_views WHERE user=?", (sid,))
            elif s["support_hold"]:
                raise Conflict("SUPPORT_HOLD")
            elif action == "start":
                # Record the thread before inference, so app restart can recover a timed-out run.
                thread = hashlib.sha256(encode([sid, payload["request_id"]]).encode()).hexdigest()
                self.store.claim(sid, thread, payload)
                self._remember_thread(sid, thread)
                view = await self.main_workflow.start(sid, payload)
                if payload["intent"] in {"CHAT", "HABIT_CHAT"} and view["status"] == "REPLIED":
                    with self.common.db.tx() as db:
                        for role, content in [
                            ("user", payload["message"]),
                            ("assistant", view["result"]["reply"]),
                        ]:
                            db.execute(
                                "INSERT OR IGNORE INTO conversations VALUES(?,?,?,?,?)",
                                (
                                    sid + ":" + rid + ":" + role,
                                    sid,
                                    role,
                                    content,
                                    datetime.now(UTC).isoformat(),
                                ),
                            )
            elif action == "resume":
                thread = payload["thread_id"]
                view = await self.main_workflow.view(sid, thread)
                current = view["interrupts"][0]["interrupt_id"] if view["interrupts"] else None
                previous = prior["before_interrupt"] if prior else None
                if previous and current != previous and view["status"] != "RUNNING":
                    pass  # Replay after checkpoint advanced but the host receipt was not saved.
                else:
                    if not previous and current != payload["interrupt_id"]:
                        raise Conflict("STALE_INTERRUPT")
                    with self.store.tx() as db:
                        db.execute(
                            "UPDATE host_requests SET before_interrupt=? WHERE user=? AND id=?",
                            (payload["interrupt_id"], sid, rid),
                        )
                    if (
                        current
                        and payload["decision"]["action"] not in view["interrupts"][0]["actions"]
                    ):
                        raise Conflict("INVALID_DECISION")
                    await self.main_workflow.resume(sid, thread, payload["decision"])
                self._remember_thread(sid, thread)
            elif action == "complete":
                completed = self.store.complete(
                    sid,
                    rid,
                    payload["plan_id"],
                    payload["version"],
                    payload["step_id"],
                    payload["occurred_at"],
                )
                # Idempotent host effects are recoverable even if a response was lost after commit.
                when = datetime.fromisoformat(payload["occurred_at"])
                plan = json.loads(self.store.plan(sid, payload["plan_id"])["body"])
                if (
                    not plan.get("habit_id")
                    and completed["status"] == "COMPLETED"
                    and when > datetime.now(UTC) - timedelta(minutes=5)
                ):
                    with self.common.db.tx() as db:
                        self.common.store.effect(
                            db,
                            sid,
                            "goal:" + rid,
                            "COMPLETION_FEEDBACK",
                            {
                                "pet": "recorded",
                            },
                        )
            elif action == "world":
                if payload["action"] == "begin":
                    self.begin_earth(sid)
                elif payload["action"] == "link":
                    profile = self.common.store.context(sid)["settings"].get("value_profile") or {}
                    with self.store.tx() as db:
                        if not earth.link_task(
                            db,
                            sid,
                            payload["world"],
                            payload.get("plan_id"),
                            payload.get("task_id"),
                            profile.get("value")
                            if profile.get("status") == "VALUE_CONFIRMED"
                            else None,
                        ):
                            raise Conflict("WORLD_TASK_UNAVAILABLE")
                        db.execute(
                            "UPDATE host_requests SET response=? WHERE user=? AND id=?",
                            (encode({"done": True}), sid, rid),
                        )
                else:
                    with self.store.tx() as db:
                        if not earth.depart(db, sid, payload["world"], payload.get("plan_id")):
                            raise Conflict("WORLD_DEPARTURE_UNAVAILABLE")
                        db.execute(
                            "UPDATE host_requests SET response=? WHERE user=? AND id=?",
                            (encode({"done": True}), sid, rid),
                        )
            elif action == "experience":
                self.store.experience(sid, payload)
            elif action == "calendar":
                # User scope prevents one user's event ID from colliding with another's.
                self.store.add_event(sid, sid + ":" + payload["event_id"], payload["window"])
            with self.store.tx() as db:
                db.execute(
                    "UPDATE host_requests SET response=? WHERE user=? AND id=?",
                    (encode({"done": True}), sid, rid),
                )
            result = await self.state(sid)
            result["operation"] = {
                "request_id": rid,
                "status": "HELD" if result["support_hold"] else "APPLIED",
                "replayed": False,
            }
            return result

    async def delete(self, sid):
        async with self.locks[sid]:
            threads = [
                r[0] for r in self.store.db.execute("SELECT id FROM threads WHERE user=?", (sid,))
            ]
            for thread in threads:
                await self.saver.adelete_thread(thread)
            with self.store.tx() as db:
                for table in [
                    "earth_opportunities",
                    "earth_voyages",
                    "world_practice_days",
                    "world_origins",
                    "habits",
                    "mission_days",
                    "step_experiences",
                    "habit_reviews",
                    "events",
                    "drafts",
                    "receipts",
                    "completions",
                    "rewards",
                    "reviews",
                    "host_threads",
                    "host_requests",
                    "host_views",
                    "readiness_acks",
                    "support_reviews",
                ]:
                    db.execute(f"DELETE FROM {table} WHERE user=?", (sid,))
                db.execute("DELETE FROM threads WHERE user=?", (sid,))
                db.execute("DELETE FROM users WHERE id=?", (sid,))
                # Cache keys are opaque hashes. Clear the cache to erase possible user content.
                db.execute("DELETE FROM role_cache")
            await self.common.delete_session(sid)
