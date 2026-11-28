"""Earth landscapes, weekly practice opportunities and explicitly chosen voyages."""

import json
from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from .world import practice_steps


def initialize(db):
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


def begin(db, user, zone):
    db.execute(
        """INSERT OR IGNORE INTO earth_voyages(user,number,zone,policy_version,legacy)
        VALUES(?,1,?,2,EXISTS(SELECT 1 FROM world_practice_days WHERE user=?))""",
        (user, zone, user),
    )


def current(db, user):
    return db.execute(
        "SELECT * FROM earth_voyages WHERE user=? ORDER BY number DESC LIMIT 1", (user,)
    ).fetchone()


def anchor_week(db, user, voyage, day, started):
    # An earlier agreement extends the same grid without moving any existing closed week.
    anchor = date.fromisoformat(voyage["anchor"] or day)
    gap = (anchor - date.fromisoformat(day)).days
    if gap > 0:
        anchor -= timedelta(weeks=(gap + 6) // 7)
    db.execute(
        "UPDATE earth_voyages SET anchor=?,origin=COALESCE(origin,?) WHERE user=? AND number=?",
        (anchor.isoformat(), started, user, voyage["number"]),
    )


def register(db, user, draft, approved_at):
    voyage = current(db, user)
    if not voyage or not draft.get("value_practice") or not draft.get("mission_day"):
        return
    day = draft["mission_day"]
    local = datetime.fromisoformat(approved_at).astimezone(ZoneInfo(voyage["zone"])).date()
    if day < local.isoformat():
        return  # Only prospectively agreed opportunities enter the review.
    anchor_week(db, user, voyage, day, local.isoformat())
    title = draft["steps"][0]["title"]
    previous = draft.get("repeat_of")
    if not previous and voyage["carry"]:
        carried = db.execute(
            "SELECT habit,title FROM earth_opportunities WHERE user=? AND plan=?",
            (user, voyage["carry"]),
        ).fetchone()
        if carried and carried["habit"] == draft["habit_id"] and carried["title"] == title:
            previous = voyage["carry"]
    db.execute(
        """INSERT OR IGNORE INTO earth_opportunities(user,plan,world,day,title,habit,repeat_of)
        VALUES(?,?,?,?,?,?,?)""",
        (user, draft["id"], voyage["number"], day, title, draft["habit_id"], previous),
    )


def link_task(db, user, number, plan_id, task_id, value, now=None):
    """Link one future calendar task by consent; its constituent steps count once."""
    voyage = current(db, user)
    record = db.execute(
        "SELECT * FROM drafts WHERE user=? AND id=? AND status='CONFIRMED' AND retired_at IS NULL",
        (user, plan_id),
    ).fetchone()
    if not value or not voyage or voyage["number"] != number or not record:
        return False
    body = json.loads(record["body"])
    if body.get("value_practice"):
        return False
    task = next((t for t in body["tasks"] if t["id"] == task_id), None)
    steps = [s for s in body["steps"] if s["task_id"] == task_id]
    stamp = now or datetime.now(UTC)
    if not task or not steps or any(not s.get("start") for s in steps):
        return False
    if min(datetime.fromisoformat(s["start"]) for s in steps) <= stamp:
        return False
    done = {
        r[0]
        for r in db.execute("SELECT step FROM completions WHERE user=? AND plan=?", (user, plan_id))
    }
    if any(s["id"] in done for s in steps):
        return False
    zone = ZoneInfo(voyage["zone"])
    day = (
        max(datetime.fromisoformat(s["end"] or s["start"]) for s in steps)
        .astimezone(zone)
        .date()
        .isoformat()
    )
    key = json.dumps([plan_id, task_id], separators=(",", ":"), ensure_ascii=False)
    db.execute(
        """INSERT OR IGNORE INTO earth_opportunities(user,plan,world,day,title,habit,parent,task,value)
      VALUES(?,?,?,?,?,'',?,?,?)""",
        (user, key, number, day, task["title"], plan_id, task_id, value),
    )
    anchor_week(db, user, voyage, day, stamp.astimezone(zone).date().isoformat())
    return True


def complete(db, user, draft, completed):
    linked = db.execute(
        """SELECT o.plan,o.task,v.zone FROM earth_opportunities o JOIN earth_voyages v
         ON o.user=v.user AND o.world=v.number WHERE o.user=? AND o.parent=? AND o.done_day IS NULL""",
        (user, draft["id"]),
    ).fetchall()
    for item in linked:
        ids = practice_steps([s for s in draft["steps"] if s["task_id"] == item["task"]])
        if ids and ids <= completed:
            times = db.execute(
                "SELECT step,occurred_at FROM completions WHERE user=? AND plan=?",
                (user, draft["id"]),
            )
            last = max(datetime.fromisoformat(r[1]) for r in times if r[0] in ids)
            db.execute(
                "UPDATE earth_opportunities SET done_day=? WHERE user=? AND plan=?",
                (last.astimezone(ZoneInfo(item["zone"])).date().isoformat(), user, item["plan"]),
            )

    if not practice_steps(draft["steps"]) <= completed:
        return
    slot = db.execute(
        """SELECT v.zone FROM earth_opportunities o JOIN earth_voyages v
        ON v.user=o.user AND v.number=o.world WHERE o.user=? AND o.plan=? AND o.done_day IS NULL""",
        (user, draft["id"]),
    ).fetchone()
    if slot:
        rows = db.execute(
            "SELECT occurred_at FROM completions WHERE user=? AND plan=?", (user, draft["id"])
        )
        last = max(datetime.fromisoformat(r[0]) for r in rows)
        db.execute(
            "UPDATE earth_opportunities SET done_day=? WHERE user=? AND plan=?",
            (last.astimezone(ZoneInfo(slot["zone"])).date().isoformat(), user, draft["id"]),
        )


def growth(days, repeats):
    return int(bool(days)) + sum(len(repeats) >= n for n in (1, 3, 5, 8))


def archives(db, user, number):
    saved = []
    for i in range(1, number):
        rows = db.execute(
            """SELECT o.done_day, p.done_day AS source FROM earth_opportunities o
            LEFT JOIN earth_opportunities p ON p.user=o.user AND p.plan=o.repeat_of
            WHERE o.user=? AND o.world=? AND o.done_day IS NOT NULL""",
            (user, i),
        )
        days = set()
        repeats = set()
        for day, source in rows:
            days.add(day)
            if source and source < day:
                repeats.add(day)
        saved.append({"number": i, "stage": growth(days, repeats), "practice_days": len(days)})
    return saved


def snapshot(db, user, now=None):
    voyage = current(db, user)
    if not voyage:
        return None
    today = (now or datetime.now(UTC)).astimezone(ZoneInfo(voyage["zone"])).date()
    number = voyage["number"]
    since = date.fromisoformat(voyage["anchor"]) if voyage["anchor"] else today
    week = max(0, (today - since).days // 7)
    weeks = defaultdict(lambda: [0, 0])
    days, repeats, candidates = set(), set(), {}
    rows = db.execute(
        """SELECT o.*, p.done_day AS previous_day, d.retired_at, d.body AS draft_body FROM earth_opportunities o
        LEFT JOIN drafts d ON d.user=o.user AND d.id=COALESCE(o.parent,o.plan)
        LEFT JOIN earth_opportunities p ON p.user=o.user AND p.plan=o.repeat_of
        WHERE o.user=? AND o.world=? ORDER BY o.done_day DESC,o.day DESC,o.plan""",
        (user, number),
    )
    linked_tasks = []
    completed_occurrences = set()
    for row in rows:
        if (
            row["retired_at"]
            and not row["done_day"]
            and datetime.fromisoformat(row["retired_at"])
            .astimezone(ZoneInfo(voyage["zone"]))
            .date()
            .isoformat()
            < row["day"]
        ):
            continue
        if row["parent"]:
            linked_tasks.append(row["plan"])
        day = date.fromisoformat(row["day"])
        index = (day - since).days // 7
        weeks[index][1] += 1
        done = row["done_day"]
        if not done:
            continue
        if row["parent"]:
            tasks = json.loads(row["draft_body"])["tasks"]
            occurrence = next(t.get("occurrence", "once") for t in tasks if t["id"] == row["task"])
            completed_occurrences.add(("task", row["task"], occurrence))
        else:
            completed_occurrences.add(("habit", row["habit"], row["day"]))
        days.add(done)
        candidates.setdefault(row["title"], {"plan_id": row["plan"], "title": row["title"]})
        if index == (date.fromisoformat(done) - since).days // 7:
            weeks[index][0] += 1
        if row["previous_day"] and row["previous_day"] < done:
            repeats.add(done)
    qualified = set()
    for index, (count, total) in weeks.items():
        if 0 <= index < week and count * 4 >= total * (2 if number == 1 else 3):
            qualified.add(index)
    if number >= 3:
        qualified = {i for i in qualified if i - 1 in qualified}
    if number == 2:
        qualified = {
            i
            for i in qualified
            if any(date.fromisoformat(d) < since + timedelta(days=7 * (i + 1)) for d in repeats)
        }
    eligible = max(qualified, default=None)
    start = since + timedelta(days=7 * week)
    first = db.execute(
        "SELECT origin FROM earth_voyages WHERE user=? AND number=1", (user,)
    ).fetchone()
    age = (today - date.fromisoformat(first[0])).days + 1 if first and first[0] else 0

    def review(index):
        count, total = weeks[index]
        return {
            "start": (since + timedelta(days=7 * index)).isoformat(),
            "done": count,
            "agreed": total,
        }

    stage = growth(days, repeats)
    carried = db.execute(
        "SELECT title FROM earth_opportunities WHERE user=? AND plan=?", (user, voyage["carry"])
    ).fetchone()
    return {
        "number": number,
        "policy_version": voyage["policy_version"],
        "completed_tasks": len(completed_occurrences),
        "required_tasks": 2 * number + 1 if voyage["policy_version"] == 2 else None,
        "departure_ready": len(completed_occurrences) >= 2 * number + 1
        if voyage["policy_version"] == 2
        else eligible is not None,
        "stage": stage,
        "practice_days": len(days),
        "repeat_days": len(repeats),
        "companion_day": min(repeats, default=None),
        "journey_day": max(0, age),
        "week": review(week),
        "week_end": (start + timedelta(days=6)).isoformat(),
        "last_week": review(week - 1) if week else None,
        "qualifying_week": review(eligible) if eligible is not None else None,
        "choices": list(candidates.values()),
        "linked_tasks": linked_tasks,
        "legacy_available": bool(
            db.execute(
                "SELECT legacy FROM earth_voyages WHERE user=? AND number=1", (user,)
            ).fetchone()[0]
        ),
        "carried_title": carried[0] if carried else None,
        "archives": archives(db, user, number),
    }


def depart(db, user, number, plan, now=None):
    state = snapshot(db, user, now)
    if not state or state["number"] != number or not state["departure_ready"]:
        return False
    if not db.execute(
        "SELECT 1 FROM earth_opportunities WHERE user=? AND world=? AND plan=? AND done_day IS NOT NULL",
        (user, number, plan),
    ).fetchone():
        return False
    v = current(db, user)
    db.execute(
        "INSERT INTO earth_voyages(user,number,zone,carry,policy_version) VALUES(?,?,?,?,2)",
        (user, number + 1, v["zone"], plan),
    )
    return True
