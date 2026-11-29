from datetime import UTC, datetime, timedelta

from standalone import Standalone

from app.core.helpers import encode


def test_plaza_days_atomic_replay_backfill_and_isolation(tmp_path):
    path = tmp_path / "goals.db"
    store = Standalone(path)
    user = "plaza"
    store.planning.ensure_user(user)
    now = datetime.now(UTC)
    approved = (now - timedelta(minutes=10)).isoformat()

    def plan(ident, day, total, habit=True):
        task = {"id": ident, "occurrence": day, "depends_on": []}
        steps = [{"id": str(i), "task_id": ident, "points": 30} for i in range(total)]
        body = {
            "id": ident,
            "version": 1,
            "mission_day": day if habit else None,
            "habit_id": "walk" if habit else None,
            "tasks": [task],
            "steps": steps,
        }
        store.db.execute(
            "INSERT INTO drafts(id,user,thread,version,body,status,approved_at) VALUES(?,?,?,1,?,'CONFIRMED',?)",
            (ident, user, ident, encode(body), approved),
        )

    def finish(plan, step, event):
        store.practice.complete(user, event, plan, 1, str(step), now.isoformat())

    def town():
        return store.plaza.snapshot(store.db, user)

    plan("work", "2026-11-20", 1, False)
    finish("work", 0, "task")
    plan("a", "2026-11-20", 2)
    finish("a", 0, "first-step")
    assert town()["stage"] == 0
    finish("a", 1, "last-step")
    finish("a", 1, "last-step")
    finish("a", 1, "fresh-event-for-same-step")
    plan("another", "2026-11-20", 1)
    finish("another", 0, "same-day")
    assert town()["practice_days"] == 1 and town()["cat_found_on"] == "2026-11-20"
    for n, date in enumerate(["2026-11-24", "2026-11-25", "2026-12-01"], 2):
        ident = f"practice-{n}"
        plan(ident, date, 1)
        finish(ident, 0, ident)
        assert town()["stage"] == min(3, n)
        assert town()["practice_days"] == n
    assert store.plaza.snapshot(store.db, "someone-else")["practice_days"] == 0
    # Simulate opening a DB made before the world tables existed.
    store.db.executescript("DROP TABLE world_origins; DROP TABLE world_practice_days")
    store.close()
    store = Standalone(path)
    restored = town()
    assert restored["stage"] == 3 and restored["practice_days"] == 4
    assert restored["voyage"] >= 2
    store.close()
    store = Standalone(path)
    assert town() == restored
    store.close()
