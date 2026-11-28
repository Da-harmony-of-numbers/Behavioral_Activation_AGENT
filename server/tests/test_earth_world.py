from datetime import UTC, datetime

from goal_workflow import earth
from goal_workflow.store import SQLiteStore


def instant(day):
    return datetime(2026, 11, day, 3, tzinfo=UTC)


def test_closed_weeks_repeat_and_explicit_departure(tmp_path):
    store = SQLiteStore(tmp_path / "earth.db")
    db = store.db
    user = "voyager"
    earth.begin(db, user, "Asia/Seoul")

    db.execute("UPDATE earth_voyages SET policy_version=1 WHERE user=?", (user,))

    def opportunity(day, done, previous=None, value=True, ident=None):
        key = ident or str(day)
        when = instant(day).isoformat()
        draft = {
            "id": key,
            "mission_day": when[:10],
            "value_practice": value,
            "habit_id": "care",
            "repeat_of": previous,
            "steps": [{"id": "a", "title": "안부 쓰기"}, {"id": "b", "title": "보내기"}],
        }
        earth.register(db, user, draft, when)
        if done:
            for step in ("a", "b"):
                db.execute("INSERT INTO completions VALUES(?,?,?,?)", (user, key, step, when))
                earth.complete(db, user, draft, {"a"} if step == "a" else {"a", "b"})
            earth.complete(db, user, draft, {"a", "b"})
        return key

    def view(day):
        return earth.snapshot(db, user, instant(day))

    assert earth.snapshot(db, "other") is None
    assert view(1)["week"]["agreed"] == 0
    opportunity(1, True, value=False, ident="homework")
    assert view(1)["stage"] == 0
    opportunity(1, True)
    assert view(1)["stage"] == 1
    opportunity(2, True, "1")
    opportunity(3, False)
    opportunity(4, False)
    assert view(7)["repeat_days"] == 1 and view(7)["stage"] == 2
    assert not earth.depart(db, user, 1, "1", instant(7))
    assert view(8)["qualifying_week"] == {"start": "2026-11-01", "agreed": 4, "done": 2}
    assert not earth.depart(db, user, 1, "other", instant(8))
    assert earth.depart(db, user, 1, "2", instant(8))
    assert not earth.depart(db, user, 1, "2", instant(8))
    assert view(8)["stage"] == 0 and view(8)["carried_title"] == "안부 쓰기"
    assert view(8)["archives"] == [{"number": 1, "stage": 2, "practice_days": 2}]
    for day in range(8, 12):
        opportunity(day, day != 11)
    assert view(15)["qualifying_week"]["done"] == 3
    assert not view(15)["departure_ready"]
    opportunity(12, True)
    opportunity(13, True)
    assert view(15)["required_tasks"] == 5
    assert earth.depart(db, user, 2, "8", instant(15))
    for day in (15, 16, 17, 18, 22, 23, 24, 25):
        opportunity(day, day not in (24, 25))
    assert not view(29)["qualifying_week"]  # 4/4 + 2/4 is not two qualifying weeks.
    store.close()
