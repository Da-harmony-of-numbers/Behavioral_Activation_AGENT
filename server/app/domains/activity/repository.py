import json

from app.core.helpers import dump

from .schemas import RecordDetails

# Tables that only the retired activity runtime wrote. They're kept for existing users.
RETIRED_TABLES = ["outbox", "handled_requests", "traces", "model_outputs", "guidance"]


class ActivityRepository:
    """app.db: plans, approvals, activity logs, growth, device events and retired tables."""

    def plan(self, db, sid, plan_id):
        row = db.execute(
            "SELECT * FROM plans WHERE session_id=? AND plan_id=?", (sid, plan_id)
        ).fetchone()
        if not row:
            return None
        proposal = json.loads(row["proposal_json"])
        return {
            **proposal["primary"],
            "alternatives": proposal["alternatives"],
            "plan_id": plan_id,
            "plan_version": row["version"],
            "status": row["status"],
            "created_at": row["created_at"],
            "review": json.loads(row["review_json"]) if row["review_json"] else None,
        }

    def set_plan_status(self, db, plan_id, status):
        db.execute("UPDATE plans SET status=? WHERE plan_id=?", (status, plan_id))

    def approval(self, db, plan_id, version):
        return db.execute(
            "SELECT * FROM approvals WHERE plan_id=? AND version=?", (plan_id, version)
        ).fetchone()

    def has_log(self, db, sid, plan_id, version):
        return bool(
            db.execute(
                "SELECT event_id FROM activity_logs WHERE session_id=? AND plan_id=? AND plan_version=?",
                (sid, plan_id, version),
            ).fetchone()
        )

    def add_completion(self, db, sid, event_id, plan, source, occurred_at, received_at):
        db.execute(
            "INSERT INTO activity_logs(event_id,session_id,plan_id,plan_version,title,outcome,source,created_at,received_at) VALUES (?,?,?,?,?,'COMPLETED',?,?,?)",
            (
                event_id,
                sid,
                plan["plan_id"],
                plan["plan_version"],
                plan["title"],
                source,
                occurred_at,
                received_at,
            ),
        )
        self.set_plan_status(db, plan["plan_id"], "COMPLETED")
        db.execute("INSERT OR IGNORE INTO growth_records VALUES (?,?)", (plan["plan_id"], sid))

    def log(self, db, sid, event_id):
        return db.execute(
            "SELECT * FROM activity_logs WHERE session_id=? AND event_id=?", (sid, event_id)
        ).fetchone()

    def correct_log(self, db, edit_id, log, correction, edited_at):
        event_id = log["event_id"]
        db.execute(
            "INSERT INTO record_edits VALUES (?,?,?,?,?)",
            (edit_id, event_id, dump(dict(log)), dump(correction), edited_at),
        )
        db.execute(
            "UPDATE activity_logs SET outcome=? WHERE event_id=?",
            (correction["outcome"], event_id),
        )
        self.set_plan_status(db, log["plan_id"], correction["outcome"])
        db.execute(
            "INSERT OR REPLACE INTO record_details VALUES (?,?)",
            (event_id, dump(correction["details"])),
        )

    def add_device_event(self, db, sid, event_id, payload, resolution, created_at):
        db.execute(
            "INSERT OR IGNORE INTO device_events VALUES (?,?,?,?,?)",
            (event_id, sid, dump(payload), resolution, created_at),
        )

    def resolution(self, db, sid, event_id):
        row = db.execute(
            "SELECT resolution FROM device_events WHERE session_id=? AND id=?", (sid, event_id)
        ).fetchone()
        return row["resolution"] if row else None

    def skip_count(self, db, sid):
        return db.execute(
            "SELECT COUNT(*) FROM device_events WHERE session_id=? AND resolution='SKIP'", (sid,)
        ).fetchone()[0]

    def growth(self, db, sid):
        return db.execute(
            "SELECT COUNT(*) FROM growth_records WHERE session_id=?", (sid,)
        ).fetchone()[0]

    def history(self, db, sid):
        rows = db.execute(
            "SELECT l.*,d.details_json FROM activity_logs l LEFT JOIN record_details d ON d.event_id=l.event_id WHERE l.session_id=? ORDER BY l.created_at DESC",
            (sid,),
        )
        history = []
        for row in rows:
            item = dict(row)
            del item["session_id"]
            details = item.pop("details_json")
            item["details"] = json.loads(details) if details else RecordDetails().model_dump()
            history.append(item)
        return history

    def recent_traces(self, db, sid):
        rows = db.execute(
            "SELECT node,detail,created_at FROM traces WHERE session_id=? ORDER BY id DESC LIMIT 40",
            (sid,),
        )
        return [dict(r) for r in rows][::-1]

    def erase(self, db, sid):
        # Foreign keys decide the order: records, then the plans they refer to.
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
        for table in ["activity_logs", "growth_records", "device_events", *RETIRED_TABLES, "plans"]:
            db.execute(f"DELETE FROM {table} WHERE session_id=?", (sid,))
