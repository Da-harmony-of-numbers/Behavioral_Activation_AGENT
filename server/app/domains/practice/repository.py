import json

from app.core.helpers import encode


class PracticeRepository:
    """goals.db: completions, receipts, rewards, step_experiences, reviews and habit_reviews."""

    # Completions and receipts

    def receipt(self, db, user, event_id):
        return db.execute(
            "SELECT * FROM receipts WHERE user=? AND event_id=?", (user, event_id)
        ).fetchone()

    def add_receipt(self, db, user, event_id, fingerprint, result):
        db.execute(
            "INSERT INTO receipts VALUES(?,?,?,?)", (user, event_id, fingerprint, encode(result))
        )

    def add_completion(self, db, user, plan_id, step_id, occurred_at):
        db.execute("INSERT INTO completions VALUES(?,?,?,?)", (user, plan_id, step_id, occurred_at))

    def completed_steps(self, db, user, plan_id):
        rows = db.execute("SELECT step FROM completions WHERE user=? AND plan=?", (user, plan_id))
        return {row["step"] for row in rows}

    def completions(self, db, user):
        rows = db.execute(
            "SELECT plan,step,occurred_at FROM completions WHERE user=? ORDER BY occurred_at DESC",
            (user,),
        )
        return [dict(r) for r in rows]

    # Rewards

    def ensure_reward(self, db, user, task):
        db.execute(
            "INSERT OR IGNORE INTO rewards(user,task,occurrence) VALUES(?,?,?)",
            (user, task["id"], task["occurrence"]),
        )

    def reward(self, db, user, task):
        return db.execute(
            "SELECT earned,completed,cosmetic FROM rewards WHERE user=? AND task=? AND occurrence=?",
            (user, task["id"], task["occurrence"]),
        ).fetchone()

    def add_points(self, db, user, task, points, completed, cosmetic):
        db.execute(
            "UPDATE rewards SET earned=earned+?,completed=MAX(completed,?),cosmetic=COALESCE(cosmetic,?) WHERE user=? AND task=? AND occurrence=?",
            (points, int(completed), cosmetic, user, task["id"], task["occurrence"]),
        )

    def rewards(self, db, user):
        rows = db.execute(
            "SELECT task,occurrence,earned,completed,cosmetic FROM rewards WHERE user=?", (user,)
        )
        return [dict(r) for r in rows]

    def completed_counts(self, db, user, task_ids):
        placeholders = ",".join("?" for _ in task_ids)
        rows = db.execute(
            f"SELECT task, COUNT(*) FROM rewards WHERE user=? AND completed=1 "
            f"AND task IN ({placeholders}) GROUP BY task",
            (user, *task_ids),
        )
        return dict(tuple(row) for row in rows)

    # Experiences and reviews

    def experience(self, db, user, plan_id, step_id, phase):
        row = db.execute(
            "SELECT body FROM step_experiences WHERE user=? AND plan=? AND step=? AND phase=?",
            (user, plan_id, step_id, phase),
        ).fetchone()
        return json.loads(row["body"]) if row else None

    def save_experience(self, db, user, plan_id, step_id, phase, scores):
        db.execute(
            "INSERT OR REPLACE INTO step_experiences VALUES(?,?,?,?,?)",
            (user, plan_id, step_id, phase, encode(scores)),
        )

    def add_review(self, db, user, thread, experience, result, action):
        db.execute(
            "INSERT OR IGNORE INTO reviews VALUES(?,?,?,?,?)",
            (thread, user, experience, encode(result), action),
        )

    def add_habit_review(self, db, user, thread, habit, day):
        db.execute(
            "INSERT OR IGNORE INTO habit_reviews VALUES(?,?,?,?)", (thread, user, habit, day)
        )

    def habit_days(self, db, user, habit_id):
        return db.execute(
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

    def habit_reflections(self, db, user, habit_id):
        return db.execute(
            "SELECT h.day,r.experience FROM habit_reviews h JOIN reviews r USING(thread,user) "
            "WHERE h.user=? AND h.habit=? ORDER BY h.rowid DESC LIMIT 14",
            (user, habit_id),
        )

    def erase(self, db, user):
        for table in [
            "step_experiences",
            "habit_reviews",
            "receipts",
            "completions",
            "rewards",
            "reviews",
        ]:
            db.execute(f"DELETE FROM {table} WHERE user=?", (user,))
