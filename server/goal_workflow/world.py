"""First-town progression, stored alongside approved mission completions."""

import json


def initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS world_origins(
        user TEXT PRIMARY KEY, policy INTEGER NOT NULL, voyage INTEGER NOT NULL,
        xp_stage INTEGER NOT NULL)""")
    db.execute("""CREATE TABLE IF NOT EXISTS world_practice_days(
        sequence INTEGER PRIMARY KEY, user TEXT NOT NULL, day TEXT NOT NULL, UNIQUE(user, day))""")
    legacy = db.execute(
        "SELECT id FROM users WHERE id NOT IN (SELECT user FROM world_origins)"
    ).fetchall()
    for (user,) in legacy:
        points = db.execute(
            "SELECT COALESCE(SUM(earned),0) FROM rewards WHERE user=?", (user,)
        ).fetchone()[0]
        voyage = 1
        while points >= 300 * voyage:
            points -= 300 * voyage
            voyage += 1
        db.execute(
            "INSERT INTO world_origins VALUES(?,1,?,?)",
            (user, voyage, min(2, points * 3 // (300 * voyage))),
        )
        plans = db.execute(
            """SELECT d.body, json_group_array(c.step) AS done FROM drafts d
            JOIN completions c ON c.user=d.user AND c.plan=d.id
            WHERE d.user=? AND d.status='CONFIRMED' GROUP BY d.id
            ORDER BY MAX(julianday(c.occurred_at)), d.id""",
            (user,),
        )
        for body, done in plans:
            record_practice_day(db, user, json.loads(body), set(json.loads(done)))


def practice_steps(steps):
    """For earlier approved plans, retain the completion rule shown at approval."""
    return {s["id"] for s in steps if s.get("is_mva")} or {s["id"] for s in steps}


def record_practice_day(db, user, draft, completed):
    if draft.get("habit_id") and draft.get("mission_day") and draft["steps"]:
        if practice_steps(draft["steps"]) <= completed:
            db.execute(
                "INSERT OR IGNORE INTO world_practice_days(user,day) VALUES(?,?)",
                (user, draft["mission_day"]),
            )


def snapshot(db, user):
    # Same snapshot for state fetch, completion receipt replay and application restart.
    row = db.execute(
        """SELECT o.voyage, o.xp_stage, COUNT(d.day) AS days FROM world_origins o
        LEFT JOIN world_practice_days d ON d.user=o.user WHERE o.user=? GROUP BY o.user""",
        (user,),
    ).fetchone()
    days = row["days"] if row else 0
    first = db.execute(
        "SELECT day FROM world_practice_days WHERE user=? ORDER BY sequence LIMIT 1", (user,)
    ).fetchone()
    stage = min(3, days)
    return {
        "place": "tram_plaza",
        "voyage": row["voyage"] if row else 1,
        "legacy_stage": row["xp_stage"] if row else 0,
        "practice_days": days,
        "stage": stage,
        "cat_found_on": first[0] if first else None,
        "change_id": f"plaza-v1-{stage}",
    }
