from app.core.helpers import dump


class NotificationRepository:
    """app.db: notification_jobs, effects and effect_receipts."""

    # Effects

    def add_effect(
        self, db, effect_id, sid, plan, kind, payload, epoch, created_at, target, expires_at
    ):
        db.execute(
            "INSERT OR IGNORE INTO effects(effect_id,session_id,plan_id,plan_version,kind,payload_json,epoch,status,created_at,target,expires_at) VALUES (?,?,?,?,?,?,?,'PENDING',?,?,?)",
            (
                effect_id,
                sid,
                plan["plan_id"] if plan else None,
                plan["plan_version"] if plan else None,
                kind,
                dump(payload),
                epoch,
                created_at,
                target,
                expires_at,
            ),
        )

    def pending_effects(self, db, sid):
        return db.execute(
            "SELECT * FROM effects WHERE session_id=? AND status='PENDING' AND target IN ('app','notification') ORDER BY created_at",
            (sid,),
        ).fetchall()

    def effect(self, db, sid, effect_id):
        return db.execute(
            "SELECT * FROM effects WHERE session_id=? AND effect_id=? AND target IN ('app','notification')",
            (sid, effect_id),
        ).fetchone()

    def set_effect_status(self, db, effect_id, status):
        db.execute("UPDATE effects SET status=? WHERE effect_id=?", (status, effect_id))

    def save_effect_result(self, db, effect_id, status, result):
        db.execute(
            "UPDATE effects SET status=?,last_result=?,retryable=? WHERE effect_id=?",
            (status, dump(result), int(result["retryable"]), effect_id),
        )

    def hold_effects(self, db, sid):
        db.execute(
            "UPDATE effects SET status='HELD' WHERE session_id=? AND status='PENDING' AND kind != 'CANCEL_NOTIFICATIONS'",
            (sid,),
        )

    def cancel_scheduling_effects(self, db, sid):
        db.execute(
            "UPDATE effects SET status='CANCELLED' WHERE session_id=? AND kind='SCHEDULE_NOTIFICATION' AND status='PENDING'",
            (sid,),
        )

    def receipt(self, db, sid, request_id):
        return db.execute(
            "SELECT * FROM effect_receipts WHERE session_id=? AND request_id=?", (sid, request_id)
        ).fetchone()

    def add_receipt(self, db, sid, request_id, effect_id, fingerprint, result):
        db.execute(
            "INSERT INTO effect_receipts VALUES (?,?,?,?,?)",
            (sid, request_id, effect_id, fingerprint, dump(result)),
        )

    # Notification jobs

    def add_job(self, db, job_id, sid, plan, due_at, expires_at, created_at):
        db.execute(
            "INSERT OR IGNORE INTO notification_jobs VALUES (?,?,?,?,?,?,?,?)",
            (
                job_id,
                sid,
                plan["plan_id"],
                plan["plan_version"],
                due_at,
                expires_at,
                "PENDING",
                created_at,
            ),
        )

    def job(self, db, sid, job_id):
        return db.execute(
            "SELECT * FROM notification_jobs WHERE session_id=? AND id=?", (sid, job_id)
        ).fetchone()

    def job_state(self, db, job_id):
        return db.execute(
            "SELECT status,expires_at FROM notification_jobs WHERE id=?", (job_id,)
        ).fetchone()

    def job_ids(self, db, sid, plan_id=None):
        query = "SELECT id FROM notification_jobs WHERE session_id=?"
        args = [sid]
        if plan_id:
            query += " AND plan_id=?"
            args.append(plan_id)
        return [r[0] for r in db.execute(query, args)]

    def pending_jobs(self, db, sid):
        rows = db.execute(
            "SELECT id,plan_id,plan_version,due_at,expires_at,status FROM notification_jobs WHERE session_id=? AND status='PENDING'",
            (sid,),
        )
        return [dict(r) for r in rows]

    def set_job_status(self, db, job_id, status):
        db.execute("UPDATE notification_jobs SET status=? WHERE id=?", (status, job_id))

    def set_pending_jobs(self, db, sid, status):
        db.execute(
            "UPDATE notification_jobs SET status=? WHERE session_id=? AND status='PENDING'",
            (status, sid),
        )

    def erase(self, db, sid):
        for table in ["notification_jobs", "effect_receipts", "effects"]:
            db.execute(f"DELETE FROM {table} WHERE session_id=?", (sid,))
