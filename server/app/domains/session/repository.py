import json

from app.core.helpers import dump


class SessionRepository:
    """app.db: sessions and preferences.

    A database trigger counts each UPDATE in state_revision, which clients can see. Merging or
    splitting these statements would change it.
    """

    def add(self, db, sid, token_hash, message, settings_json, created_at):
        db.execute(
            "INSERT INTO sessions(session_id,token_hash,message,created_at) VALUES (?,?,?,?)",
            (sid, token_hash, message, created_at),
        )
        db.execute(
            "INSERT INTO preferences(session_id,settings_json,last_seen) VALUES (?,?,?)",
            (sid, settings_json, created_at),
        )

    def find_id(self, db, token_hash):
        row = db.execute(
            "SELECT session_id FROM sessions WHERE token_hash=?", (token_hash,)
        ).fetchone()
        return row["session_id"] if row else None

    def find(self, db, sid):
        row = db.execute("SELECT * FROM sessions WHERE session_id=?", (sid,)).fetchone()
        return dict(row) if row else None

    def preferences(self, db, sid):
        return dict(db.execute("SELECT * FROM preferences WHERE session_id=?", (sid,)).fetchone())

    def settings(self, db, sid):
        return json.loads(
            db.execute(
                "SELECT settings_json FROM preferences WHERE session_id=?", (sid,)
            ).fetchone()[0]
        )

    def save_settings(self, db, sid, settings):
        db.execute(
            "UPDATE preferences SET settings_json=? WHERE session_id=?", (dump(settings), sid)
        )

    def set_barrier(self, db, sid, plan_id):
        db.execute("UPDATE preferences SET barrier_plan_id=? WHERE session_id=?", (plan_id, sid))

    def bump_context(self, db, sid):
        db.execute(
            "UPDATE sessions SET context_revision=context_revision+1 WHERE session_id=?", (sid,)
        )

    def set_message(self, db, sid, message):
        db.execute("UPDATE sessions SET message=? WHERE session_id=?", (message, sid))

    def finish_plan(self, db, sid, plan_id, message):
        db.execute(
            "UPDATE sessions SET active_plan_id=CASE WHEN active_plan_id=? THEN NULL ELSE active_plan_id END,context_revision=context_revision+1,message=? WHERE session_id=?",
            (plan_id, message, sid),
        )

    def hold(self, db, sid, reason, message):
        db.execute(
            "UPDATE sessions SET support_hold=1,support_reason=?,epoch=epoch+1,context_revision=context_revision+1,message=? WHERE session_id=?",
            (reason, message, sid),
        )

    def update_hold_reason(self, db, sid, reason, strongest):
        db.execute(
            "UPDATE sessions SET context_revision=context_revision+1, support_reason=CASE WHEN support_reason=? THEN support_reason ELSE ? END WHERE session_id=?",
            (strongest, reason, sid),
        )

    def release(self, db, sid, message):
        db.execute(
            "UPDATE sessions SET support_hold=0,support_reason=NULL,epoch=epoch+1,context_revision=context_revision+1,message=? WHERE session_id=?",
            (message, sid),
        )

    def erase(self, db, sid):
        db.execute("DELETE FROM preferences WHERE session_id=?", (sid,))
        db.execute("DELETE FROM sessions WHERE session_id=?", (sid,))
