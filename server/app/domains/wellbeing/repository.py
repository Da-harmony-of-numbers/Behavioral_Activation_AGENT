from app.core.helpers import dump


class WellbeingRepository:
    """app.db: checkins and assessments."""

    def add_checkin(self, db, checkin_id, sid, local_date, energy, mood, note, created_at):
        db.execute(
            "INSERT INTO checkins VALUES (?,?,?,?,?,?,?)",
            (checkin_id, sid, local_date, energy, mood, note, created_at),
        )

    def checkins(self, db, sid):
        rows = db.execute(
            "SELECT id,local_date,energy,mood,note,created_at FROM checkins WHERE session_id=? ORDER BY created_at DESC",
            (sid,),
        )
        return [dict(r) for r in rows]

    def add_assessment(self, db, assessment_id, sid, answers, created_at):
        db.execute(
            "INSERT INTO assessments VALUES (?,?,?,?,?,?)",
            (assessment_id, sid, dump(answers), sum(answers), answers[8], created_at),
        )

    def assessments(self, db, sid):
        rows = db.execute(
            "SELECT id,total,item9,created_at FROM assessments WHERE session_id=? ORDER BY created_at DESC",
            (sid,),
        )
        return [dict(r) for r in rows]

    def latest_assessment(self, db, sid):
        row = db.execute(
            "SELECT id,total,item9 FROM assessments WHERE session_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1",
            (sid,),
        ).fetchone()
        return dict(row) if row else None

    def erase(self, db, sid):
        for table in ["checkins", "assessments"]:
            db.execute(f"DELETE FROM {table} WHERE session_id=?", (sid,))


class ReadinessRepository:
    """goals.db: readiness_acks."""

    def acknowledged_assessment(self, db, user):
        row = db.execute("SELECT assessment FROM readiness_acks WHERE user=?", (user,)).fetchone()
        return row["assessment"] if row else None

    def acknowledge(self, db, user, assessment_id):
        db.execute("INSERT OR REPLACE INTO readiness_acks VALUES(?,?)", (user, assessment_id))

    def erase(self, db, user):
        db.execute("DELETE FROM readiness_acks WHERE user=?", (user,))
