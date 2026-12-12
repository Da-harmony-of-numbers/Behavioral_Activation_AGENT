class WellbeingRepository:
    """app.db: checkins."""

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

    def erase(self, db, sid):
        db.execute("DELETE FROM checkins WHERE session_id=?", (sid,))
