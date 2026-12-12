"""SQL for the request receipts in app.db and goals.db."""

import json

from app.core.helpers import dump, encode


class JournalRepository:
    """app.db: request_journal."""

    def find(self, db, sid, request_id):
        return db.execute(
            "SELECT * FROM request_journal WHERE session_id=? AND request_id=?", (sid, request_id)
        ).fetchone()

    def add(self, db, sid, request_id, fingerprint, thread_id, plan_id):
        db.execute(
            "INSERT INTO request_journal(session_id,request_id,fingerprint,thread_id,plan_id) VALUES (?,?,?,?,?)",
            (sid, request_id, fingerprint, thread_id, plan_id),
        )

    def finish(self, db, sid, request_id, response):
        db.execute(
            "UPDATE request_journal SET status='DONE',response_json=? WHERE session_id=? AND request_id=?",
            (dump(response), sid, request_id),
        )

    def erase(self, db, sid):
        db.execute("DELETE FROM request_journal WHERE session_id=?", (sid,))


class AppliedOperationRepository:
    """app.db: applied_operations."""

    def find(self, db, sid, key):
        row = db.execute(
            "SELECT result_json FROM applied_operations WHERE session_id=? AND operation_key=?",
            (sid, key),
        ).fetchone()
        return json.loads(row[0]) if row else None

    def add(self, db, sid, key, result):
        db.execute("INSERT INTO applied_operations VALUES (?,?,?)", (sid, key, dump(result)))

    def erase(self, db, sid):
        db.execute("DELETE FROM applied_operations WHERE session_id=?", (sid,))


class HostRequestRepository:
    """goals.db: host_requests."""

    def find(self, db, user, request_id):
        return db.execute(
            "SELECT * FROM host_requests WHERE user=? AND id=?", (user, request_id)
        ).fetchone()

    def add(self, db, user, request_id, fingerprint, epoch):
        db.execute(
            "INSERT INTO host_requests VALUES(?,?,?,?,NULL,NULL)",
            (user, request_id, fingerprint, epoch),
        )

    def save_interrupt(self, db, user, request_id, interrupt_id):
        db.execute(
            "UPDATE host_requests SET before_interrupt=? WHERE user=? AND id=?",
            (interrupt_id, user, request_id),
        )

    def finish(self, db, user, request_id):
        db.execute(
            "UPDATE host_requests SET response=? WHERE user=? AND id=?",
            (encode({"done": True}), user, request_id),
        )

    def erase(self, db, user):
        db.execute("DELETE FROM host_requests WHERE user=?", (user,))
