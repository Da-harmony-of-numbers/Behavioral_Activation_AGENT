"""goals.db tables and the upgrades for files created by earlier versions.

SQLite keeps the text of each CREATE statement, so leave existing statements as they are.
"""

import json


def create_records(db):
    db.executescript("""
        PRAGMA journal_mode=WAL;
        PRAGMA busy_timeout=5000;
        CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, revision INTEGER DEFAULT 0,
          support INTEGER DEFAULT 0, profile TEXT DEFAULT '{}');
        CREATE TABLE IF NOT EXISTS threads(id TEXT PRIMARY KEY,user TEXT NOT NULL,input TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,user TEXT NOT NULL,start TEXT NOT NULL,
          end TEXT NOT NULL,plan TEXT,active INTEGER DEFAULT 1);
        CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY,user TEXT NOT NULL,thread TEXT NOT NULL,
          version INTEGER NOT NULL,body TEXT NOT NULL,status TEXT DEFAULT 'DRAFT',
          approved_at TEXT,retired_at TEXT,UNIQUE(thread,version));
        CREATE TABLE IF NOT EXISTS receipts(user TEXT,event_id TEXT,fingerprint TEXT,result TEXT,
          PRIMARY KEY(user,event_id));
        CREATE TABLE IF NOT EXISTS completions(user TEXT,plan TEXT,step TEXT,occurred_at TEXT,
          PRIMARY KEY(user,plan,step));
        CREATE TABLE IF NOT EXISTS rewards(user TEXT,task TEXT,occurrence TEXT,earned INTEGER DEFAULT 0,
          completed INTEGER DEFAULT 0,cosmetic TEXT,PRIMARY KEY(user,task,occurrence));
        CREATE TABLE IF NOT EXISTS reviews(thread TEXT PRIMARY KEY,user TEXT,experience TEXT,result TEXT,action TEXT);
        CREATE TABLE IF NOT EXISTS habit_reviews(thread TEXT PRIMARY KEY, user TEXT, habit TEXT, day TEXT);
        CREATE TABLE IF NOT EXISTS habits(user TEXT PRIMARY KEY, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS mission_days(user TEXT, day TEXT, plan TEXT, PRIMARY KEY(user,day));
        CREATE TABLE IF NOT EXISTS step_experiences(user TEXT, plan TEXT, step TEXT, phase TEXT,
          body TEXT NOT NULL, PRIMARY KEY(user,plan,step,phase));
        CREATE TABLE IF NOT EXISTS role_cache(key TEXT PRIMARY KEY,body TEXT NOT NULL);
        """)


def create_worlds(db):
    db.execute("""CREATE TABLE IF NOT EXISTS world_origins(
        user TEXT PRIMARY KEY, policy INTEGER NOT NULL, voyage INTEGER NOT NULL,
        xp_stage INTEGER NOT NULL)""")
    db.execute("""CREATE TABLE IF NOT EXISTS world_practice_days(
        sequence INTEGER PRIMARY KEY, user TEXT NOT NULL, day TEXT NOT NULL, UNIQUE(user, day))""")
    # The first confirmed plaza departure wins. Later worlds continue from this record.
    db.execute("""CREATE TABLE IF NOT EXISTS world_departures(
        user TEXT PRIMARY KEY, place TEXT NOT NULL, departed_on TEXT NOT NULL,
        practice_days INTEGER NOT NULL)""")
    _add_missing_origins(db)
    db.execute("""CREATE TABLE IF NOT EXISTS earth_voyages(
        user TEXT, number INTEGER, zone TEXT NOT NULL, origin TEXT, anchor TEXT,
        carry TEXT, legacy INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user,number))""")
    if "policy_version" not in {r[1] for r in db.execute("PRAGMA table_info(earth_voyages)")}:
        db.execute("ALTER TABLE earth_voyages ADD COLUMN policy_version INTEGER NOT NULL DEFAULT 1")
    db.execute("""CREATE TABLE IF NOT EXISTS earth_opportunities(
        user TEXT, plan TEXT, world INTEGER, day TEXT NOT NULL, title TEXT NOT NULL,
        habit TEXT NOT NULL, repeat_of TEXT, done_day TEXT, parent TEXT, task TEXT, value TEXT, PRIMARY KEY(user,plan))""")
    db.execute(
        """CREATE INDEX IF NOT EXISTS earth_by_world ON earth_opportunities(user,world,day)"""
    )


def _add_missing_origins(db):
    """Give users from before the plaza a starting point based on their earlier XP and practice."""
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
            draft = json.loads(body)
            if _practised(draft, set(json.loads(done))):
                db.execute(
                    "INSERT OR IGNORE INTO world_practice_days(user,day) VALUES(?,?)",
                    (user, draft["mission_day"]),
                )


def _practised(draft, completed):
    """The plaza rule at the time of this upgrade, kept here so later changes can't alter it."""
    if not (draft.get("habit_id") and draft.get("mission_day") and draft["steps"]):
        return False
    steps = draft["steps"]
    required = {s["id"] for s in steps if s.get("is_mva")} or {s["id"] for s in steps}
    return required <= completed


def create_request_tables(db):
    db.executescript("""
        CREATE TABLE IF NOT EXISTS host_threads(thread TEXT PRIMARY KEY, user TEXT, epoch INTEGER);
        CREATE TABLE IF NOT EXISTS host_requests(user TEXT, id TEXT, fingerprint TEXT,
          epoch INTEGER, before_interrupt TEXT, response TEXT, PRIMARY KEY(user,id));
        CREATE TABLE IF NOT EXISTS host_views(user TEXT PRIMARY KEY, thread TEXT);
        """)


def expire_incompatible_threads(db):
    # goals.db has its own schema version. Expire incompatible checkpoints once,
    # retaining confirmed plans, activity records and valid Main Workflow threads.
    if db.execute("PRAGMA user_version").fetchone()[0] >= 1:
        return
    columns = {r["name"] for r in db.execute("PRAGMA table_info(host_threads)")}
    version_filter = "revision < 2 AND " if "revision" in columns else ""
    db.execute(
        "UPDATE host_threads SET epoch=-1 WHERE "
        + version_filter
        + """EXISTS (
                    SELECT 1 FROM threads t WHERE t.id=host_threads.thread AND t.user=host_threads.user
                    AND COALESCE(json_extract(t.input,'$.intent'),'') NOT IN
                        ('HABIT','HABIT_SETUP','HABIT_CHAT','HABIT_REVIEW')
                )"""
    )
    if "revision" in columns:
        db.execute("ALTER TABLE host_threads DROP COLUMN revision")
    db.execute("PRAGMA user_version=1")


def create_support_tables(db):
    db.execute(
        "CREATE TABLE IF NOT EXISTS support_reviews(user TEXT, epoch INTEGER, context_revision INTEGER, assessment TEXT, returned INTEGER NOT NULL DEFAULT 0, reference TEXT NOT NULL, PRIMARY KEY(user,epoch))"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS readiness_acks(user TEXT PRIMARY KEY, assessment TEXT NOT NULL)"
    )
