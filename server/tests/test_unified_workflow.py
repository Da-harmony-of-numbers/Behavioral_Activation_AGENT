from datetime import UTC, datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

import httpx
import pytest
from standalone import Standalone
from test_goal_api import decision, plan_request, post

from app.core.config import Settings
from app.core.errors import Conflict
from app.core.helpers import encode
from app.domains.workflow.repository import ThreadRepository
from app.main import create_app
from scripts.record_support_review import record


def pending(state):
    return state["goal_workspace"]["run"]["interrupts"][0]


@pytest.fixture
async def fresh(tmp_path):
    app = create_app(Settings(data_dir=tmp_path))
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        who = (await client.post("/api/sessions")).json()
        client.headers["Authorization"] = "Bearer " + who["access_token"]
        yield app, client, who["session_id"]


async def screen(client, answers):
    response = await client.post(
        "/api/assessments", json={"request_id": str(uuid4()), "answers": answers}
    )
    assert response.is_success
    return response.json()


async def test_readiness_no_inference_until_separate_safety_answer(fresh):
    app, client, _ = fresh
    state = await post(client, "start", plan_request(profile={"values": []}))
    assert pending(state)["reason"] == "PROFILE_REQUIRED"
    state = await post(
        client, "resume", decision(state, "update", changes={"profile": {"values": ["관계"]}})
    )
    assert pending(state)["reason"] == "SCREENING_REQUIRED"
    await screen(client, [3] * 8 + [0])
    state = await post(client, "resume", decision(state, "update"))
    assert pending(state)["reason"] == "CARE_OFFER"
    assert not app.state.container.goals.connection.execute("SELECT 1 FROM role_cache").fetchone()
    state = await post(client, "resume", decision(state, "rest"))
    assert state["goal_workspace"]["run"]["status"] == "RESTING"


async def test_clinical_return_requires_review_of_same_episode(fresh, tmp_path):
    _, client, sid = fresh
    state = await screen(client, [0] * 8 + [1])
    assert state["support_hold"]
    epoch = state["goal_workspace"]["support_epoch"]
    body = {"request_id": str(uuid4()), "support_epoch": epoch, "message": "다시 시작하고 싶어요"}
    assert (await client.post("/api/goals/support-return", json=body)).status_code == 409
    record(tmp_path, sid, epoch, "followup-1")
    state = await post(client, "support-return", body)
    assert not state["support_hold"]
    state = await post(client, "start", plan_request())
    assert pending(state)["reason"] == "CURRENT_SAFETY"
    held = await post(client, "resume", decision(state, "urgent_help"))
    assert held["support_hold"] and "긴급 지원" in held["support_reason"]


async def test_detail_uses_one_planner_and_parent_approval(fresh):
    app, client, sid = fresh
    await screen(client, [0] * 9)
    state = await post(client, "start", plan_request(intent="HABIT", tasks=[]))
    state = await post(client, "resume", decision(state, "continue_safe"))
    state = await post(
        client, "resume", decision(state, "select", topic_id=pending(state)["topics"][0]["id"])
    )
    thread = state["goal_workspace"]["run"]["thread_id"]
    small = await post(client, "resume", decision(state, "shrink"))
    assert (
        pending(small)["draft"]["steps"][0]["title"] != pending(state)["draft"]["steps"][0]["title"]
    )
    stale = decision(small)
    app.state.container.goals.connection.executemany(
        "INSERT INTO rewards(user,task,occurrence,completed) VALUES(?,?,?,?)",
        [
            (sid, "study", "last-week", 1),
            (sid, "study", "unfinished", 0),
            (sid, "unrelated", "once", 1),
            ("other-user", "study", "once", 1),
        ],
    )
    calls = []
    roles = app.state.container.engine.roles
    original = roles.generate

    async def traced(role, task, data, schema):
        calls.append((role, data))
        return await original(role, task, data, schema)

    roles.generate = traced
    state = await post(
        client,
        "resume",
        decision(
            small,
            "detail",
            changes={"tasks": plan_request()["tasks"], "goals": plan_request()["goals"]},
        ),
    )
    assert [role for role, _ in calls] == ["Action Shaping Agent"]
    data = calls[0][1]
    assert data["values"] == ["배움"]
    assert data["goals"][0]["title"] == "학습"
    assert data["completed_occurrences"] == {"study": 1}
    assert data["tasks"][0]["id"] == "study" and data["windows"] and data["mode"] == "general"
    assert "2단계" in pending(state)["guidance"] and "30분" in pending(state)["guidance"]
    assert state["goal_workspace"]["run"]["thread_id"] == thread
    assert not state["goal_workspace"]["plans"]
    assert len(pending(state)["draft"]["steps"]) == 2
    assert (await client.post("/api/goals/resume", json=stale)).status_code == 409
    state = await post(client, "resume", decision(state))
    assert len(state["goal_workspace"]["plans"]) == 1


async def test_progress_counts_occurrences_and_only_moves_on_request(fresh):
    app, _, sid = fresh
    db, earth = app.state.container.goals.connection, app.state.container.earth
    now = datetime.now(UTC)
    for i in range(3):
        body = {
            "id": f"p{i}",
            "habit_id": f"h{i}",
            "value_practice": True,
            "mission_day": now.astimezone(ZoneInfo(earth.current(db, sid)["zone"]))
            .date()
            .isoformat(),
            "steps": [{"id": "a", "title": f"목표 {i}"}],
        }
        earth.register(db, sid, body, now.isoformat())
        db.execute(
            "INSERT INTO completions VALUES(?,?,?,?)", (sid, body["id"], "a", now.isoformat())
        )
        earth.complete(db, sid, body, {"a"})
        earth.complete(db, sid, body, {"a"})
        state = earth.snapshot(db, sid)
        assert state["number"] == 1
        assert state["completed_tasks"] == i + 1
        assert state["departure_ready"] == (i == 2)
    assert earth.depart(db, sid, 1, "p1")
    assert not earth.depart(db, sid, 1, "p1")
    state = earth.snapshot(db, sid)
    assert (state["number"], state["completed_tasks"], state["required_tasks"]) == (2, 0, 5)


async def test_breaking_down_the_same_mission_retains_its_value(fresh):
    _, client, _ = fresh
    await screen(client, [0] * 9)
    state = await post(client, "start", plan_request(intent="HABIT", tasks=[]))
    state = await post(client, "resume", decision(state, "continue_safe"))
    state = await post(
        client, "resume", decision(state, "select", topic_id=pending(state)["topics"][0]["id"])
    )
    original = pending(state)["draft"]
    assert original["value_practice"]
    detail = await post(client, "resume", decision(state, "detail"))
    refined = pending(detail)["draft"]
    assert refined["value_practice"] and refined["habit_id"] == original["habit_id"]
    assert refined["mission_day"] == original["mission_day"]


@pytest.mark.parametrize(
    ("failure", "reason", "attempts"),
    [
        ("timeout", "PLANNER_TIMEOUT", 2),
        ("schema", "INVALID_PROPOSAL", 2),
        ("duration", "TASK_DURATION_CHANGED", 1),
    ],
)
async def test_detail_failure_returns_to_parent_without_new_agent(fresh, failure, reason, attempts):
    app, client, _ = fresh
    await screen(client, [0] * 9)
    state = await post(client, "start", plan_request())
    roles = app.state.container.engine.roles
    calls = []

    async def fail_plan(role, task, data, schema):
        calls.append(role)
        if failure == "timeout":
            raise TimeoutError
        if failure == "schema":
            return schema.model_validate({"steps": []})
        return schema.model_validate(
            {
                "steps": [
                    {
                        "id": "one",
                        "task_id": "study",
                        "title": "자료 펴기",
                        "minutes": 1,
                        "friction_score": 1,
                        "completion_criteria": "자료가 펼쳐져 있어요.",
                    }
                ]
            }
        )

    roles.generate = fail_plan
    state = await post(client, "resume", decision(state, "continue_safe"))
    assert pending(state)["reason"] == reason
    assert pending(state)["guidance"]
    assert calls == ["Action Shaping Agent"] * attempts
    assert not state["goal_workspace"]["plans"]
    state = await post(client, "resume", decision(state, "rest"))
    assert state["goal_workspace"]["run"]["status"] == "RESTING"


async def test_detail_topic_reuses_saved_value_on_return(fresh):
    _, client, _ = fresh
    await screen(client, [0] * 9)
    state = await post(client, "start", plan_request(intent="HABIT", tasks=[], goals=[]))
    state = await post(client, "resume", decision(state, "continue_safe"))
    state = await post(
        client, "resume", decision(state, "select", topic_id=pending(state)["topics"][0]["id"])
    )
    await post(client, "resume", decision(state, "cancel"))
    state = await post(client, "start", plan_request(profile={}, tasks=[], goals=[]))
    assert pending(state)["kind"] == "topic_choice"
    state = await post(
        client, "resume", decision(state, "select", topic_id=pending(state)["topics"][0]["id"])
    )
    assert pending(state)["kind"] == "plan_approval"
    assert not state["goal_workspace"]["plans"]


@pytest.mark.parametrize("has_revision", [True, False])
async def test_upgrade_keeps_main_threads_and_expires_incompatible_checkpoints(
    fresh, tmp_path, has_revision
):
    app, _, sid = fresh
    container = app.state.container
    epoch = container.sessions.get(sid)["epoch"]
    path = tmp_path / "upgrade-goals.db"
    seed = Standalone(path)
    seed.planning.ensure_user(sid)
    # Go back to a file from before the host tables had a schema version.
    for table in ["host_requests", "host_views", "support_reviews", "readiness_acks"]:
        seed.db.execute(f"DROP TABLE {table}")
    seed.db.executescript("DROP TABLE host_threads; PRAGMA user_version=0")
    seed.db.execute("CREATE TABLE host_threads(thread TEXT PRIMARY KEY, user TEXT, epoch INTEGER)")
    if has_revision:
        seed.db.execute("ALTER TABLE host_threads ADD COLUMN revision INTEGER NOT NULL DEFAULT 1")
    for thread, intent in [("practice", "HABIT"), ("outdated", "PLAN")]:
        ThreadRepository().add_thread(seed.db, thread, sid, encode({"intent": intent}))
        seed.db.execute(
            "INSERT INTO host_threads(thread,user,epoch) VALUES(?,?,?)", (thread, sid, epoch)
        )
    if has_revision:
        ThreadRepository().add_thread(seed.db, "current-detail", sid, encode({"intent": "PLAN"}))
        seed.db.execute("INSERT INTO host_threads VALUES(?,?,?,2)", ("current-detail", sid, epoch))
    draft = seed.planning.draft(sid, "outdated", 1, {"steps": []})
    seed.close()

    for _ in range(2):
        store = Standalone(path, container.support)
        try:
            store.threads.own(sid, "practice")
            if has_revision:
                store.threads.own(sid, "current-detail")
            with pytest.raises(Conflict, match="WORKFLOW_EXPIRED"):
                store.threads.claim(sid, "outdated", {"intent": "PLAN"})
            store.threads.claim(sid, "fresh-plan", {"intent": "PLAN"})
            assert store.planning.plan(sid, draft["id"])["id"] == draft["id"]
        finally:
            store.close()


async def test_minimum_action_keeps_original_task_open_and_replays_once(fresh):
    app, client, sid = fresh
    await screen(client, [0] * 9)
    start = datetime.now(UTC) + timedelta(hours=1)
    req = plan_request(
        energy="low",
        windows=[{"start": start.isoformat(), "end": (start + timedelta(minutes=2)).isoformat()}],
    )
    state = await post(client, "start", req)
    state = await post(client, "resume", decision(state, "continue_safe"))
    draft = pending(state)["draft"]
    assert draft["scope"] == "first_action" and draft["tasks"][0]["minutes"] == 30
    (step,) = draft["steps"]
    assert step["is_mva"] and step["minutes"] <= 2 and step["completion_criteria"]
    assert step["friction_score"] <= 2
    await post(client, "resume", decision(state))
    event = {
        "event_id": str(uuid4()),
        "plan_id": draft["id"],
        "version": draft["version"],
        "step_id": step["id"],
        "occurred_at": datetime.now(UTC).isoformat(),
    }
    state = await post(client, "complete", event)
    (reward,) = state["goal_workspace"]["rewards"]
    assert 0 < reward["earned"] <= 80 and not reward["completed"] and not reward["cosmetic"]
    again = await post(client, "complete", {**event, "event_id": str(uuid4())})
    assert again["goal_workspace"]["rewards"] == [reward]
    assert not app.state.container.practice.done(sid, draft["tasks"][0])


async def test_downscale_replaces_only_selected_draft_step(fresh):
    app, client, _ = fresh
    await screen(client, [0] * 9)
    state = await post(client, "start", plan_request())
    state = await post(client, "resume", decision(state, "continue_safe"))
    original = pending(state)["draft"]
    untouched, target = original["steps"]
    roles = app.state.container.engine.roles
    generate = roles.generate
    seen = []

    async def trace(role, task, data, schema):
        seen.append(data)
        return await generate(role, task, data, schema)

    roles.generate = trace
    edited = await post(
        client,
        "resume",
        decision(
            state,
            "shrink_step",
            changes={"source_step_id": target["id"], "barrier_note": "첫 부분이 길어요."},
        ),
    )
    draft = pending(edited)["draft"]
    assert seen[0]["source_step"]["id"] == target["id"] and seen[0]["trigger_mode"] == "downscale"
    assert seen[0]["barrier_note"] == "첫 부분이 길어요."
    assert draft["version"] > original["version"] and not edited["goal_workspace"]["plans"]
    assert (
        draft["steps"][0]["id"] == untouched["id"]
        and draft["steps"][0]["title"] == untouched["title"]
    )
    parts = draft["steps"][1:]
    assert 1 <= len(parts) <= 3 and parts[0]["minutes"] <= 5
    assert sum(s["minutes"] for s in parts) == target["minutes"]
    assert target["id"] not in {s["id"] for s in draft["steps"]}
    assert (await client.post("/api/goals/resume", json=decision(state))).status_code == 409
    await post(client, "resume", decision(edited))


async def test_first_action_can_be_selected_when_full_plan_wont_fit(fresh):
    _, client, _ = fresh
    await screen(client, [0] * 9)
    start = datetime.now(UTC)
    state = await post(
        client,
        "start",
        plan_request(
            windows=[
                {"start": start.isoformat(), "end": (start + timedelta(minutes=2)).isoformat()}
            ]
        ),
    )
    state = await post(client, "resume", decision(state, "continue_safe"))
    assert pending(state)["reason"] == "INSUFFICIENT_TIME"
    state = await post(client, "resume", decision(state, "minimum"))
    assert pending(state)["draft"]["scope"] == "first_action"
    assert pending(state)["draft"]["tasks"][0]["id"] == "study"


async def test_value_practice_counts_at_mva_and_full_bonus_waits(fresh):
    app, client, sid = fresh
    await screen(client, [0] * 9)
    state = await post(client, "start", plan_request(intent="HABIT", tasks=[]))
    state = await post(client, "resume", decision(state, "continue_safe"))
    state = await post(
        client, "resume", decision(state, "select", topic_id=pending(state)["topics"][0]["id"])
    )
    state = await post(client, "resume", decision(state, "detail"))
    draft = pending(state)["draft"]
    state = await post(
        client,
        "resume",
        decision(state, "shrink_step", changes={"source_step_id": draft["steps"][0]["id"]}),
    )
    draft = pending(state)["draft"]
    assert draft["value_practice"] and len(draft["steps"]) >= 2
    await post(client, "resume", decision(state))
    for i, step in enumerate(draft["steps"]):
        state = await post(
            client,
            "complete",
            {
                "event_id": str(uuid4()),
                "plan_id": draft["id"],
                "version": draft["version"],
                "step_id": step["id"],
                "occurred_at": datetime.now(UTC).isoformat(),
            },
        )
        workspace = state["goal_workspace"]
        assert workspace["world"]["practice_days"] == 1
        assert workspace["earth"]["completed_tasks"] == 1
        assert bool(workspace["rewards"][0]["completed"]) == (i == len(draft["steps"]) - 1)


@pytest.mark.parametrize("bad", [{"minutes": 6}, {"friction_score": 3}])
async def test_invalid_first_action_does_not_reach_approval(fresh, bad):
    app, client, _ = fresh
    await screen(client, [0] * 9)
    state = await post(client, "start", plan_request())

    async def invalid(role, task, data, schema):
        return schema(
            steps=[
                {
                    "id": "one",
                    "task_id": "study",
                    "title": "자료 하나 열기",
                    "minutes": 1,
                    "friction_score": 1,
                    "completion_criteria": "자료가 열려 있어요.",
                    **bad,
                }
            ]
        )

    app.state.container.engine.roles.generate = invalid
    state = await post(client, "resume", decision(state, "continue_safe"))
    assert pending(state)["reason"] == "INVALID_PROPOSAL"
    assert not state["goal_workspace"]["plans"]
