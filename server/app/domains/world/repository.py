class PlazaRepository:
    """goals.db: world_origins, world_practice_days and world_departures."""

    def ensure_origin(self, db, user):
        db.execute("INSERT OR IGNORE INTO world_origins VALUES(?,1,1,0)", (user,))

    def add_practice_day(self, db, user, day):
        db.execute("INSERT OR IGNORE INTO world_practice_days(user,day) VALUES(?,?)", (user, day))

    def progress(self, db, user):
        return db.execute(
            """SELECT o.voyage, o.xp_stage, COUNT(d.day) AS days FROM world_origins o
        LEFT JOIN world_practice_days d ON d.user=o.user WHERE o.user=? GROUP BY o.user""",
            (user,),
        ).fetchone()

    def first_practice_day(self, db, user):
        row = db.execute(
            "SELECT day FROM world_practice_days WHERE user=? ORDER BY sequence LIMIT 1", (user,)
        ).fetchone()
        return row["day"] if row else None

    def add_departure(self, db, user, place, day, practice_days):
        db.execute(
            "INSERT OR IGNORE INTO world_departures VALUES(?,?,?,?)",
            (user, place, day, practice_days),
        )

    def departed_on(self, db, user):
        row = db.execute(
            "SELECT departed_on FROM world_departures WHERE user=?", (user,)
        ).fetchone()
        return row["departed_on"] if row else None

    def erase(self, db, user):
        for table in ["world_departures", "world_practice_days", "world_origins"]:
            db.execute(f"DELETE FROM {table} WHERE user=?", (user,))


class EarthRepository:
    """goals.db: earth_voyages and earth_opportunities.

    Some reads also use drafts and completions. Planning and practice write those tables in the
    same transaction.
    """

    # Voyages

    def begin(self, db, user, zone):
        db.execute(
            """INSERT OR IGNORE INTO earth_voyages(user,number,zone,policy_version,legacy)
        VALUES(?,1,?,2,EXISTS(SELECT 1 FROM world_practice_days WHERE user=?))""",
            (user, zone, user),
        )

    def depart(self, db, user, number, zone, carry):
        db.execute(
            "INSERT INTO earth_voyages(user,number,zone,carry,policy_version) VALUES(?,?,?,?,2)",
            (user, number, zone, carry),
        )

    def current(self, db, user):
        return db.execute(
            "SELECT * FROM earth_voyages WHERE user=? ORDER BY number DESC LIMIT 1", (user,)
        ).fetchone()

    def first(self, db, user):
        return db.execute(
            "SELECT origin,legacy FROM earth_voyages WHERE user=? AND number=1", (user,)
        ).fetchone()

    def set_anchor(self, db, user, number, anchor, origin):
        db.execute(
            "UPDATE earth_voyages SET anchor=?,origin=COALESCE(origin,?) WHERE user=? AND number=?",
            (anchor, origin, user, number),
        )

    # Opportunities

    def add_practice(self, db, user, plan, number, day, title, habit, repeat_of):
        db.execute(
            """INSERT OR IGNORE INTO earth_opportunities(user,plan,world,day,title,habit,repeat_of)
        VALUES(?,?,?,?,?,?,?)""",
            (user, plan, number, day, title, habit, repeat_of),
        )

    def add_task(self, db, user, key, number, day, title, plan_id, task_id, value):
        db.execute(
            """INSERT OR IGNORE INTO earth_opportunities(user,plan,world,day,title,habit,parent,task,value)
      VALUES(?,?,?,?,?,'',?,?,?)""",
            (user, key, number, day, title, plan_id, task_id, value),
        )

    def opportunity(self, db, user, key):
        return db.execute(
            "SELECT habit,title FROM earth_opportunities WHERE user=? AND plan=?", (user, key)
        ).fetchone()

    def opportunities(self, db, user, number):
        return db.execute(
            """SELECT o.*, p.done_day AS previous_day, d.retired_at, d.body AS draft_body FROM earth_opportunities o
        LEFT JOIN drafts d ON d.user=o.user AND d.id=COALESCE(o.parent,o.plan)
        LEFT JOIN earth_opportunities p ON p.user=o.user AND p.plan=o.repeat_of
        WHERE o.user=? AND o.world=? ORDER BY o.done_day DESC,o.day DESC,o.plan""",
            (user, number),
        )

    def open_tasks(self, db, user, plan_id):
        return db.execute(
            """SELECT o.plan,o.task,v.zone FROM earth_opportunities o JOIN earth_voyages v
         ON o.user=v.user AND o.world=v.number WHERE o.user=? AND o.parent=? AND o.done_day IS NULL""",
            (user, plan_id),
        ).fetchall()

    def open_practice(self, db, user, plan_id):
        return db.execute(
            """SELECT v.zone FROM earth_opportunities o JOIN earth_voyages v
        ON v.user=o.user AND v.number=o.world WHERE o.user=? AND o.plan=? AND o.done_day IS NULL""",
            (user, plan_id),
        ).fetchone()

    def completion_times(self, db, user, plan_id):
        rows = db.execute(
            "SELECT step,occurred_at FROM completions WHERE user=? AND plan=?", (user, plan_id)
        )
        return {row["step"]: row["occurred_at"] for row in rows}

    def finish(self, db, user, key, day):
        db.execute(
            "UPDATE earth_opportunities SET done_day=? WHERE user=? AND plan=?", (day, user, key)
        )

    def is_finished(self, db, user, number, key):
        return bool(
            db.execute(
                "SELECT 1 FROM earth_opportunities WHERE user=? AND world=? AND plan=? AND done_day IS NOT NULL",
                (user, number, key),
            ).fetchone()
        )

    def finished_days(self, db, user, number):
        """Each finished day, with the day of the practice it repeats."""
        return db.execute(
            """SELECT o.done_day, p.done_day AS source FROM earth_opportunities o
            LEFT JOIN earth_opportunities p ON p.user=o.user AND p.plan=o.repeat_of
            WHERE o.user=? AND o.world=? AND o.done_day IS NOT NULL""",
            (user, number),
        )

    def erase(self, db, user):
        for table in ["earth_opportunities", "earth_voyages"]:
            db.execute(f"DELETE FROM {table} WHERE user=?", (user,))
