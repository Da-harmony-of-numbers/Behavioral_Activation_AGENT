import json

from app.core.helpers import encode


class ThreadRepository:
    """goals.db: threads, host_threads, host_views and role_cache."""

    def thread(self, db, thread):
        return db.execute("SELECT * FROM threads WHERE id=?", (thread,)).fetchone()

    def add_thread(self, db, thread, user, body):
        db.execute("INSERT INTO threads VALUES(?,?,?)", (thread, user, body))

    def thread_ids(self, db, user):
        return [r["id"] for r in db.execute("SELECT id FROM threads WHERE user=?", (user,))]

    def epoch(self, db, thread):
        row = db.execute("SELECT epoch FROM host_threads WHERE thread=?", (thread,)).fetchone()
        return row["epoch"] if row else None

    def set_epoch(self, db, thread, user, epoch):
        db.execute(
            "INSERT OR IGNORE INTO host_threads(thread,user,epoch) VALUES(?,?,?)",
            (thread, user, epoch),
        )

    def current(self, db, user):
        row = db.execute("SELECT thread FROM host_views WHERE user=?", (user,)).fetchone()
        return row["thread"] if row else None

    def set_current(self, db, user, thread):
        db.execute("INSERT OR REPLACE INTO host_views VALUES(?,?)", (user, thread))

    def forget_current(self, db, user):
        db.execute("DELETE FROM host_views WHERE user=?", (user,))

    def cached(self, db, key):
        row = db.execute("SELECT body FROM role_cache WHERE key=?", (key,)).fetchone()
        return json.loads(row["body"]) if row else None

    def add_cached(self, db, key, value):
        db.execute("INSERT OR IGNORE INTO role_cache VALUES(?,?)", (key, encode(value)))

    def erase(self, db, user):
        for table in ["host_threads", "host_views", "threads"]:
            db.execute(f"DELETE FROM {table} WHERE user=?", (user,))
        # Cache keys are opaque hashes. Clear the cache to erase possible user content.
        db.execute("DELETE FROM role_cache")


class ConversationRepository:
    """app.db: conversations."""

    def add(self, db, message_id, sid, role, content, created_at):
        db.execute(
            "INSERT OR IGNORE INTO conversations VALUES(?,?,?,?,?)",
            (message_id, sid, role, content, created_at),
        )

    def messages(self, db, sid):
        rows = db.execute(
            "SELECT id,role,content,created_at FROM conversations WHERE session_id=? ORDER BY created_at",
            (sid,),
        )
        return [dict(r) for r in rows]

    def erase(self, db, sid):
        db.execute("DELETE FROM conversations WHERE session_id=?", (sid,))
