"""SQLite business records. Checkpoints belong to a separate checkpointer."""

import hashlib
import json
import secrets
import sqlite3
import threading
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta

from . import earth, world
from .models import Window


class Conflict(ValueError):
    pass


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


class SQLiteStore:
    def __init__(self, path):
        self.db = sqlite3.connect(str(path), isolation_level=None, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.lock = threading.RLock()
        self.db.executescript("""
        PRAGMA journal_mode=WAL;
        PRAGMA busy_timeout=5000;
        CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, revision INTEGER DEFAULT 0,
          support INTEGER DEFAULT 0, profile TEXT DEFAULT '{}');
        CREATE TABLE IF NOT EXISTS threads(id TEXT PRIMARY KEY,user TEXT NOT NULL,input TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,user TEXT NOT NULL,start TEXT NOT NULL,
          end TEXT NOT NULL,plan TEXT,active INTEGER DEFAULT 1);
        CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY,user TEXT NOT NULL,thread TEXT NOT NULL,
          version INTEGER NOT NULL,body TEXT NOT NULL,status TEXT DEFAULT 'DRAFT',
          approved_at TEXT,retired_at TEXT,UNIQUE(thread,version));
        CREATE TABLE IF NOT EXISTS receipts(user TEXT,event_id TEXT,fingerprint TEXT,result TEXT,
          PRIMARY KEY(user,event_id));
        CREATE TABLE IF NOT EXISTS completions(user TEXT,plan TEXT,step TEXT,occurred_at TEXT,
          PRIMARY KEY(user,plan,step));
        CREATE TABLE IF NOT EXISTS rewards(user TEXT,task TEXT,occurrence TEXT,earned INTEGER DEFAULT 0,
          completed INTEGER DEFAULT 0,cosmetic TEXT,PRIMARY KEY(user,task,occurrence));
        CREATE TABLE IF NOT EXISTS reviews(thread TEXT PRIMARY KEY,user TEXT,experience TEXT,result TEXT,action TEXT);
        CREATE TABLE IF NOT EXISTS habit_reviews(thread TEXT PRIMARY KEY, user TEXT, habit TEXT, day TEXT);
        CREATE TABLE IF NOT EXISTS habits(user TEXT PRIMARY KEY, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS mission_days(user TEXT, day TEXT, plan TEXT, PRIMARY KEY(user,day));
        CREATE TABLE IF NOT EXISTS step_experiences(user TEXT, plan TEXT, step TEXT, phase TEXT,
          body TEXT NOT NULL, PRIMARY KEY(user,plan,step,phase));
        CREATE TABLE IF NOT EXISTS role_cache(key TEXT PRIMARY KEY,body TEXT NOT NULL);
        """)

        with self.tx() as db:
            world.initialize(db)
            earth.initialize(db)

    @contextmanager
    def tx(self):
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                yield self.db
                self.db.commit()
            except BaseException:
                self.db.rollback()
                raise

    def close(self):
        self.db.close()

    def ensure(self, user):
        with self.tx() as db:
            db.execute("INSERT OR IGNORE INTO users(id) VALUES(?)", (user,))
            db.execute("INSERT OR IGNORE INTO world_origins VALUES(?,1,1,0)", (user,))

    def claim(self, user, thread, request):
        self.ensure(user)
        body = encode(request)
        with self.tx() as db:
            row = db.execute("SELECT * FROM threads WHERE id=?", (thread,)).fetchone()
            if row:
                if row["user"] != user or row["input"] != body:
                    raise Conflict("THREAD_INPUT_CONFLICT")
                return False
            db.execute("INSERT INTO threads VALUES(?,?,?)", (thread, user, body))
            return True

    def own(self, user, thread):
        row = self.db.execute("SELECT user FROM threads WHERE id=?", (thread,)).fetchone()
        if not row or row["user"] != user:
            raise Conflict("THREAD_OWNER_MISMATCH")

    def revision(self, user):
        return self.db.execute("SELECT revision FROM users WHERE id=?", (user,)).fetchone()[0]

    def readiness_status(self, user):
        """Standalone stores have no clinical assessment adapter."""
        return "missing"

    def supported(self, user):
        row = self.db.execute("SELECT support FROM users WHERE id=?", (user,)).fetchone()
        return bool(row and row[0])

    def enter_support(self, user):
        self.ensure(user)
        with self.tx() as db:
            db.execute("UPDATE users SET support=1,revision=revision+1 WHERE id=?", (user,))

    def resume_support(self, user):
        # Host application must collect a fresh user input before calling this method.
        with self.tx() as db:
            db.execute("UPDATE users SET support=0,revision=revision+1 WHERE id=?", (user,))

    def add_event(self, user, event_id, window):
        self.ensure(user)
        w = Window.model_validate(window)
        with self.tx() as db:
            row = db.execute(
                "SELECT user, start, end FROM events WHERE id=?", (event_id,)
            ).fetchone()
            if row and row[0] != user:
                raise Conflict("EVENT_OWNER_MISMATCH")
            if (
                row
                and datetime.fromisoformat(row["start"]) == w.start
                and datetime.fromisoformat(row["end"]) == w.end
            ):
                return
            db.execute(
                "INSERT INTO events(id,user,start,end) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET start=excluded.start,end=excluded.end",
                (event_id, user, w.start.isoformat(), w.end.isoformat()),
            )
            db.execute("UPDATE users SET revision=revision+1 WHERE id=?", (user,))

    def busy(self, user, ignore_plan=None):
        if ignore_plan:
            self.plan(user, ignore_plan)
        return [
            Window(start=r["start"], end=r["end"])
            for r in self.db.execute(
                "SELECT * FROM events WHERE user=? AND active=1 AND (plan IS NULL OR plan!=?)",
                (user, ignore_plan or ""),
            )
        ]

    def history(self, user):
        return [
            dict(r)
            for r in self.db.execute(
                "SELECT task,occurrence,earned,completed,cosmetic FROM rewards WHERE user=?",
                (user,),
            )
        ]

    def completed_counts(self, user, task_ids):
        if not task_ids:
            return {}
        placeholders = ",".join("?" for _ in task_ids)
        rows = self.db.execute(
            f"SELECT task, COUNT(*) FROM rewards WHERE user=? AND completed=1 "
            f"AND task IN ({placeholders}) GROUP BY task",
            (user, *task_ids),
        )
        return dict(rows)

    def record_review(self, user, thread, experience, result, action, *, habit=None, day=None):
        with self.tx() as db:
            db.execute(
                "INSERT OR IGNORE INTO reviews VALUES(?,?,?,?,?)",
                (thread, user, experience, encode(result), action),
            )

            if habit:
                db.execute(
                    "INSERT OR IGNORE INTO habit_reviews VALUES(?,?,?,?)",
                    (thread, user, habit, day),
                )

    def calendar_snapshot(self, user, ignore_plan=None):
        with self.tx():
            return self.revision(user), self.busy(user, ignore_plan)

    def habit(self, user):
        row = self.db.execute("SELECT body FROM habits WHERE user=?", (user,)).fetchone()
        return json.loads(row[0]) if row else None

    def save_habit(self, user, habit, previous_id):
        with self.tx() as db:
            current = self.habit(user)
            if current == habit:
                return True
            if (current or {}).get("id") != previous_id:
                return False
            db.execute("INSERT OR REPLACE INTO habits VALUES(?,?)", (user, encode(habit)))
            return True

    def daily_plan(self, user, day):
        row = self.db.execute(
            "SELECT d.body FROM mission_days m JOIN drafts d ON d.id=m.plan "
            "WHERE m.user=? AND m.day=? AND d.retired_at IS NULL",
            (user, day),
        ).fetchone()
        return json.loads(row[0]) if row else None

    def experience(self, user, data):
        plan, step, phase = data["plan_id"], data["step_id"], data["phase"]
        with self.tx() as db:
            row = self.plan(user, plan)
            if row["status"] != "CONFIRMED" or row["version"] != data["version"]:
                raise Conflict("APPROVAL_REQUIRED")
            draft = json.loads(row["body"])
            if not draft.get("habit_id") or step not in {s["id"] for s in draft["steps"]}:
                raise Conflict("UNKNOWN_STEP")
            prior = db.execute(
                "SELECT body FROM step_experiences WHERE user=? AND plan=? AND step=? AND phase=?",
                (user, plan, step, phase),
            ).fetchone()
            scores = {
                k: v
                for k, v in data.items()
                if k in ("mood", "energy", "mastery", "pleasure") and v is not None
            }
            if prior and prior[0] == encode(scores):
                return
            done = db.execute(
                "SELECT 1 FROM completions WHERE user=? AND plan=? AND step=?", (user, plan, step)
            ).fetchone()
            if (phase == "after") != bool(done):
                raise Conflict("EXPERIENCE_PHASE_MISMATCH")
            db.execute(
                "INSERT OR REPLACE INTO step_experiences VALUES(?,?,?,?,?)",
                (user, plan, step, phase, encode(scores)),
            )

    def habit_history(self, user, habit_id):
        rows = self.db.execute(
            """
            SELECT m.day,c.occurred_at,e.phase,e.body FROM mission_days m
            JOIN drafts d ON d.id=m.plan AND d.user=m.user
            LEFT JOIN completions c ON c.plan=m.plan AND c.user=m.user
            LEFT JOIN step_experiences e ON e.plan=m.plan AND e.user=m.user
            WHERE m.user=? AND json_extract(d.body,'$.habit_id')=? AND json_extract(d.body,'$.focus_task_id') IS NULL
            ORDER BY m.day DESC LIMIT 28
        """,
            (user, habit_id),
        )
        days = {}
        for row in rows:
            entry = days.setdefault(
                row["day"], {"day": row["day"], "reported_complete": bool(row["occurred_at"])}
            )
            if row["phase"]:
                entry[row["phase"]] = json.loads(row["body"])
        for entry in days.values():
            before = entry.get("before", {}).get("mood")
            after = entry.get("after", {}).get("mood")
            if before is not None and after is not None:
                entry["mood_change"] = after - before
        for row in self.db.execute(
            "SELECT h.day,r.experience FROM habit_reviews h JOIN reviews r USING(thread,user) "
            "WHERE h.user=? AND h.habit=? ORDER BY h.rowid DESC LIMIT 14",
            (user, habit_id),
        ):
            entry = days.setdefault(row["day"], {"day": row["day"]})
            entry.setdefault("reflections", []).append(row["experience"])
        return sorted(days.values(), key=lambda d: d["day"], reverse=True)[:14]

    def cache(self, key, value=None):
        with self.tx() as db:
            if value is not None:
                db.execute("INSERT OR IGNORE INTO role_cache VALUES(?,?)", (key, encode(value)))
            row = db.execute("SELECT body FROM role_cache WHERE key=?", (key,)).fetchone()
            return json.loads(row[0]) if row else None

    def done(self, user, task):
        row = self.db.execute(
            "SELECT completed FROM rewards WHERE user=? AND task=? AND occurrence=?",
            (user, task["id"], task["occurrence"]),
        ).fetchone()
        return bool(row and row[0])

    def draft(self, user, thread, version, body):
        draft_id = hashlib.sha256(f"{thread}:{version}".encode()).hexdigest()[:24]
        result = {**body, "id": draft_id, "version": version}
        with self.tx() as db:
            existing = db.execute("SELECT body FROM drafts WHERE id=?", (draft_id,)).fetchone()
            if existing:
                return json.loads(existing[0])
            db.execute(
                "INSERT INTO drafts(id,user,thread,version,body) VALUES(?,?,?,?,?)",
                (draft_id, user, thread, version, encode(result)),
            )
        return result

    def plan(self, user, plan_id):
        row = self.db.execute(
            "SELECT * FROM drafts WHERE id=? AND user=?", (plan_id, user)
        ).fetchone()
        if not row:
            raise Conflict("PLAN_OWNER_MISMATCH")
        return dict(row)

    def commit(self, user, thread, draft):
        with self.tx() as db:
            row = db.execute(
                "SELECT * FROM drafts WHERE id=? AND user=? AND thread=?",
                (draft["id"], user, thread),
            ).fetchone()
            if not row or row["version"] != draft["version"]:
                raise Conflict("STALE_PLAN")
            if row["status"] == "CONFIRMED":
                return json.loads(row["body"])
            latest = db.execute(
                "SELECT MAX(version) FROM drafts WHERE thread=?", (thread,)
            ).fetchone()[0]
            if latest != draft["version"]:
                raise Conflict("STALE_PLAN")
            current = db.execute("SELECT * FROM users WHERE id=?", (user,)).fetchone()
            if current["support"]:
                raise Conflict("SUPPORT_HOLD")
            saved = json.loads(row["body"])
            if encode(saved) != encode(draft):
                raise Conflict("DRAFT_MISMATCH")
            if draft.get("mission_day"):
                active = self.habit(user)
                if not active or active["id"] != draft["habit_id"]:
                    raise Conflict("HABIT_CHANGED")
                if self.daily_plan(user, draft["mission_day"]):
                    raise Conflict("MISSION_ALREADY_CONFIRMED")
                db.execute(
                    "INSERT OR REPLACE INTO mission_days VALUES(?,?,?)",
                    (user, draft["mission_day"], draft["id"]),
                )
            scheduled = [step for step in draft["steps"] if step["start"] is not None]
            if scheduled and current["revision"] != draft["calendar_revision"]:
                raise Conflict("CALENDAR_CHANGED")
            timestamp = datetime.now(UTC).isoformat()
            replaced = draft.get("replaces_plan_id")
            if replaced:
                old = self.plan(user, replaced)
                if old["status"] != "CONFIRMED" or old["retired_at"]:
                    raise Conflict("STALE_REPLACEMENT")
                db.execute("UPDATE drafts SET retired_at=? WHERE id=?", (timestamp, replaced))
                db.execute("UPDATE events SET active=0 WHERE plan=?", (replaced,))
            for step in scheduled:
                db.execute(
                    "INSERT OR IGNORE INTO events(id,user,start,end,plan) VALUES(?,?,?,?,?)",
                    (draft["id"] + ":" + step["id"], user, step["start"], step["end"], draft["id"]),
                )
            db.execute(
                "UPDATE drafts SET status='CONFIRMED',approved_at=? WHERE id=?",
                (timestamp, draft["id"]),
            )
            earth.register(db, user, draft, timestamp)
            if scheduled or replaced:
                db.execute("UPDATE users SET revision=revision+1 WHERE id=?", (user,))
        return draft

    def complete(self, user, event_id, plan_id, version, step_id, occurred_at):
        when = datetime.fromisoformat(occurred_at)
        if (
            when.tzinfo is None
            or when.utcoffset() is None
            or when > datetime.now(UTC) + timedelta(minutes=5)
        ):
            raise Conflict("INVALID_EVENT_TIME")
        fingerprint = encode([plan_id, version, step_id, occurred_at])
        with self.tx() as db:
            receipt = db.execute(
                "SELECT * FROM receipts WHERE user=? AND event_id=?", (user, event_id)
            ).fetchone()
            if receipt:
                if receipt["fingerprint"] != fingerprint:
                    raise Conflict("EVENT_ID_CONFLICT")
                return {**json.loads(receipt["result"]), "replayed": True}
            row = self.plan(user, plan_id)
            if self.supported(user):
                raise Conflict("SUPPORT_HOLD")
            if (
                row["status"] != "CONFIRMED"
                or row["version"] != version
                or when < datetime.fromisoformat(row["approved_at"])
                or (row["retired_at"] and when > datetime.fromisoformat(row["retired_at"]))
            ):
                raise Conflict("APPROVAL_REQUIRED")
            draft = json.loads(row["body"])
            step = next((s for s in draft["steps"] if s["id"] == step_id), None)
            if not step:
                raise Conflict("UNKNOWN_STEP")
            existing = db.execute(
                "SELECT 1 FROM completions WHERE user=? AND plan=? AND step=?",
                (user, plan_id, step_id),
            ).fetchone()
            points, cosmetic = 0, None
            if not existing:
                preceding = []
                for candidate in draft["steps"]:
                    if candidate["id"] == step_id:
                        break
                    if candidate["task_id"] == step["task_id"]:
                        preceding.append(candidate["id"])
                completed_before = {
                    r[0]
                    for r in db.execute(
                        "SELECT step FROM completions WHERE user=? AND plan=?", (user, plan_id)
                    )
                }
                task = next(t for t in draft["tasks"] if t["id"] == step["task_id"])
                prerequisites = [t for t in draft["tasks"] if t["id"] in task["depends_on"]]
                if not set(preceding) <= completed_before or any(
                    not self.done(user, t) for t in prerequisites
                ):
                    raise Conflict("PREREQUISITE_INCOMPLETE")
                db.execute(
                    "INSERT INTO completions VALUES(?,?,?,?)", (user, plan_id, step_id, occurred_at)
                )
                task = next(t for t in draft["tasks"] if t["id"] == step["task_id"])
                key = (user, task["id"], task["occurrence"])
                db.execute("INSERT OR IGNORE INTO rewards(user,task,occurrence) VALUES(?,?,?)", key)
                earned = db.execute(
                    "SELECT earned FROM rewards WHERE user=? AND task=? AND occurrence=?", key
                ).fetchone()[0]
                related = [s for s in draft["steps"] if s["task_id"] == task["id"]]
                completed = {
                    r[0]
                    for r in db.execute(
                        "SELECT step FROM completions WHERE user=? AND plan=?", (user, plan_id)
                    )
                }
                world.record_practice_day(db, user, draft, completed)
                earth.complete(db, user, draft, completed)
                all_done = draft.get("scope") != "first_action" and all(
                    s["id"] in completed for s in related
                )
                ceiling = 100 if all_done else 80
                points = max(0, min(ceiling - earned, step["points"] + (20 if all_done else 0)))
                if all_done:
                    prior = db.execute(
                        "SELECT cosmetic FROM rewards WHERE user=? AND task=? AND occurrence=?", key
                    ).fetchone()[0]
                    cosmetic = prior or secrets.choice(["artifact_a", "artifact_b", "artifact_c"])
                db.execute(
                    "UPDATE rewards SET earned=earned+?,completed=MAX(completed,?),cosmetic=COALESCE(cosmetic,?) WHERE user=? AND task=? AND occurrence=?",
                    (points, int(all_done), cosmetic, *key),
                )
            result = {
                "status": "DUPLICATE" if existing else "COMPLETED",
                "step_id": step_id,
                "points_awarded": points,
                "replayed": False,
                "cosmetic": cosmetic,
            }
            db.execute(
                "INSERT INTO receipts VALUES(?,?,?,?)",
                (user, event_id, fingerprint, encode(result)),
            )
            return result
