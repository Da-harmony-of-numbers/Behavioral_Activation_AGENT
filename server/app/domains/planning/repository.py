import json

from app.core.helpers import encode


class PlanningRepository:
    """goals.db: users, events, drafts, habits and mission_days."""

    # Users: the calendar revision, and the flag that blocks approvals during support

    def ensure_user(self, db, user):
        db.execute("INSERT OR IGNORE INTO users(id) VALUES(?)", (user,))

    def user(self, db, user):
        return db.execute("SELECT * FROM users WHERE id=?", (user,)).fetchone()

    def bump_revision(self, db, user):
        db.execute("UPDATE users SET revision=revision+1 WHERE id=?", (user,))

    def set_support(self, db, user, support):
        db.execute(
            "UPDATE users SET support=?,revision=revision+1 WHERE id=?", (int(support), user)
        )

    # Calendar

    def event(self, db, event_id):
        return db.execute("SELECT user,start,end FROM events WHERE id=?", (event_id,)).fetchone()

    def save_event(self, db, event_id, user, start, end):
        db.execute(
            "INSERT INTO events(id,user,start,end) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET start=excluded.start,end=excluded.end",
            (event_id, user, start, end),
        )

    def add_plan_event(self, db, user, plan_id, step):
        db.execute(
            "INSERT OR IGNORE INTO events(id,user,start,end,plan) VALUES(?,?,?,?,?)",
            (plan_id + ":" + step["id"], user, step["start"], step["end"], plan_id),
        )

    def busy(self, db, user, ignore_plan=None):
        rows = db.execute(
            "SELECT * FROM events WHERE user=? AND active=1 AND (plan IS NULL OR plan!=?)",
            (user, ignore_plan or ""),
        )
        return [{"start": r["start"], "end": r["end"]} for r in rows]

    def external_events(self, db, user):
        rows = db.execute(
            "SELECT start,end FROM events WHERE user=? AND active=1 AND plan IS NULL "
            "ORDER BY start",
            (user,),
        )
        return [dict(r) for r in rows]

    # Drafts and confirmed plans

    def plan(self, db, user, plan_id):
        row = db.execute("SELECT * FROM drafts WHERE id=? AND user=?", (plan_id, user)).fetchone()
        return dict(row) if row else None

    def active_plan(self, db, user, plan_id):
        row = db.execute(
            "SELECT body FROM drafts WHERE user=? AND id=? AND status='CONFIRMED' AND retired_at IS NULL",
            (user, plan_id),
        ).fetchone()
        return json.loads(row["body"]) if row else None

    def confirmed_plans(self, db, user):
        rows = db.execute(
            "SELECT * FROM drafts WHERE user=? AND status='CONFIRMED' ORDER BY approved_at DESC",
            (user,),
        )
        return [{**json.loads(r["body"]), "retired_at": r["retired_at"]} for r in rows]

    def draft(self, db, draft_id):
        row = db.execute("SELECT body FROM drafts WHERE id=?", (draft_id,)).fetchone()
        return json.loads(row["body"]) if row else None

    def add_draft(self, db, user, thread, draft):
        db.execute(
            "INSERT INTO drafts(id,user,thread,version,body) VALUES(?,?,?,?,?)",
            (draft["id"], user, thread, draft["version"], encode(draft)),
        )

    def latest_version(self, db, thread):
        return db.execute("SELECT MAX(version) FROM drafts WHERE thread=?", (thread,)).fetchone()[0]

    def confirm(self, db, plan_id, approved_at):
        db.execute(
            "UPDATE drafts SET status='CONFIRMED',approved_at=? WHERE id=?", (approved_at, plan_id)
        )

    def retire(self, db, plan_id, retired_at):
        db.execute("UPDATE drafts SET retired_at=? WHERE id=?", (retired_at, plan_id))
        db.execute("UPDATE events SET active=0 WHERE plan=?", (plan_id,))

    # Habits and mission days

    def habit(self, db, user):
        row = db.execute("SELECT body FROM habits WHERE user=?", (user,)).fetchone()
        return json.loads(row["body"]) if row else None

    def save_habit(self, db, user, habit):
        db.execute("INSERT OR REPLACE INTO habits VALUES(?,?)", (user, encode(habit)))

    def daily_plan(self, db, user, day):
        row = db.execute(
            "SELECT d.body FROM mission_days m JOIN drafts d ON d.id=m.plan "
            "WHERE m.user=? AND m.day=? AND d.retired_at IS NULL",
            (user, day),
        ).fetchone()
        return json.loads(row["body"]) if row else None

    def set_mission_day(self, db, user, day, plan_id):
        db.execute("INSERT OR REPLACE INTO mission_days VALUES(?,?,?)", (user, day, plan_id))

    def erase(self, db, user):
        for table in ["habits", "mission_days", "events", "drafts"]:
            db.execute(f"DELETE FROM {table} WHERE user=?", (user,))
        db.execute("DELETE FROM users WHERE id=?", (user,))
