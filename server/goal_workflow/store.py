"""SQLite business records. Checkpoints belong to a separate checkpointer."""

import hashlib
import json
import secrets
import sqlite3
import threading
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta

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
        CREATE TABLE IF NOT EXISTS role_cache(key TEXT PRIMARY KEY,body TEXT NOT NULL);
        """)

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

    def save_profile(self, user, profile):
        with self.tx() as db:
            db.execute("UPDATE users SET profile=? WHERE id=?", (encode(profile), user))

    def add_event(self, user, event_id, window):
        self.ensure(user)
        w = Window.model_validate(window)
        with self.tx() as db:
            row = db.execute("SELECT user FROM events WHERE id=?", (event_id,)).fetchone()
            if row and row[0] != user:
                raise Conflict("EVENT_OWNER_MISMATCH")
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

    def record_review(self, user, thread, experience, result, action):
        with self.tx() as db:
            db.execute(
                "INSERT OR IGNORE INTO reviews VALUES(?,?,?,?,?)",
                (thread, user, experience, encode(result), action),
            )

    def calendar_snapshot(self, user, ignore_plan=None):
        with self.tx():
            return self.revision(user), self.busy(user, ignore_plan)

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
            if current["revision"] != draft["calendar_revision"]:
                raise Conflict("CALENDAR_CHANGED")
            saved = json.loads(row["body"])
            if encode(saved) != encode(draft):
                raise Conflict("DRAFT_MISMATCH")
            timestamp = datetime.now(UTC).isoformat()
            replaced = draft.get("replaces_plan_id")
            if replaced:
                old = self.plan(user, replaced)
                if old["status"] != "CONFIRMED" or old["retired_at"]:
                    raise Conflict("STALE_REPLACEMENT")
                db.execute("UPDATE drafts SET retired_at=? WHERE id=?", (timestamp, replaced))
                db.execute("UPDATE events SET active=0 WHERE plan=?", (replaced,))
            for step in draft["steps"]:
                db.execute(
                    "INSERT OR IGNORE INTO events(id,user,start,end,plan) VALUES(?,?,?,?,?)",
                    (draft["id"] + ":" + step["id"], user, step["start"], step["end"], draft["id"]),
                )
            db.execute(
                "UPDATE drafts SET status='CONFIRMED',approved_at=? WHERE id=?",
                (timestamp, draft["id"]),
            )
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
                all_done = all(s["id"] in completed for s in related)
                points = min(100 - earned, step["points"] + (20 if all_done else 0))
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
