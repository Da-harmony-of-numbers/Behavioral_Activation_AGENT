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


async def test_plaza_departure_is_locked_then_recorded_once(tmp_path):
    import httpx

    from app.core.config import Settings
    from app.main import create_app

    app = create_app(Settings(data_dir=tmp_path))
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        creds = (await client.post("/api/sessions")).json()
        client.headers["Authorization"] = "Bearer " + creds["access_token"]
        sid = (await client.get("/api/state")).json()["session_id"]

        def depart(request_id, day):
            return client.post(
                "/api/goals/depart", json={"request_id": request_id, "local_day": day}
            )

        locked = await depart("early", "2026-11-26")
        assert locked.status_code == 409
        assert locked.json()["error"]["code"] == "DEPARTURE_LOCKED"

        goals = app.state.container.goals
        with goals.tx() as db:
            for day in ["2026-11-20", "2026-11-22", "2026-11-25"]:
                db.execute("INSERT INTO world_practice_days(user,day) VALUES(?,?)", (sid, day))
        opened = (await client.get("/api/state")).json()["goal_workspace"]["world"]
        assert opened["stage"] == 3 and opened["departed_on"] is None

        first = await depart("go", "2026-11-26")
        assert first.status_code == 200, first.text
        town = first.json()["goal_workspace"]["world"]
        assert town["departed_on"] == "2026-11-26"
        # Departure is a separate change, so the app plays its farewell once and not the tree growth.
        assert town["stage"] == 3
        assert town["change_id"] == opened["change_id"] + "-departed"

        # A support hold blocks the departure, but a repeat of an applied request still replays.
        app.state.container.support.enter_from_goal(sid)
        held = await depart("held", "2026-11-27")
        assert held.status_code == 409 and held.json()["error"]["code"] == "SUPPORT_HOLD"

        replay = await depart("go", "2026-11-26")
        assert replay.json()["operation"]["replayed"] is True
        epoch = (await client.get("/api/state")).json()["goal_workspace"]["support_epoch"]
        back = await client.post(
            "/api/goals/support-return",
            json={"request_id": "back", "support_epoch": epoch, "message": "다시 시작할게요"},
        )
        assert back.status_code == 200, back.text
        later = await depart("again", "2026-11-30")
        assert later.json()["goal_workspace"]["world"]["departed_on"] == "2026-11-26"

        assert (await client.delete("/api/session")).status_code == 204
        left = goals.connection.execute(
            "SELECT COUNT(*) FROM world_departures WHERE user=?", (sid,)
        ).fetchone()[0]
        assert left == 0
