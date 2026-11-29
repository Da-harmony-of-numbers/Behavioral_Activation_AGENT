"""Host API, common data and the actual durable graph are tested together."""

from datetime import UTC, datetime, timedelta
from uuid import uuid4

import httpx
import pytest

from app.core.config import Settings
from app.main import create_app


def uid():
    return str(uuid4())


def plan_request(**patch):
    start = datetime.now(UTC)
    return {
        "request_id": uid(),
        "intent": "PLAN",
        "profile": {"values": ["배움"]},
        "goals": [{"id": "g", "title": "학습", "period": "daily"}],
        "tasks": [{"id": "study", "title": "자료 정리", "goal_id": "g", "minutes": 30}],
        "windows": [{"start": start.isoformat(), "end": (start + timedelta(hours=3)).isoformat()}],
        **patch,
    }


async def finish_onboarding(client):
    recorded = await client.post("/api/assessments", json={"request_id": uid(), "answers": [0] * 9})
    assert recorded.status_code == 200
    check = await post(client, "start", plan_request())
    assert check["goal_workspace"]["run"]["interrupts"][0]["reason"] == "CURRENT_SAFETY"
    consent = await post(client, "resume", decision(check, "continue_safe"))
    await post(client, "resume", decision(consent, "cancel"))


@pytest.fixture
async def api(tmp_path):
    app = create_app(Settings(data_dir=tmp_path))
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        creds = (await client.post("/api/sessions")).json()
        client.headers["Authorization"] = "Bearer " + creds["access_token"]
        await finish_onboarding(client)
        yield app, client, creds


async def post(client, path, body):
    response = await client.post("/api/goals/" + path, json=body)
    assert response.status_code == 200, response.text
    return response.json()


def decision(state, action="approve", **kwargs):
    run = state["goal_workspace"]["run"]
    waiting = run["interrupts"][0]
    draft = waiting.get("draft")
    return {
        "request_id": uid(),
        "thread_id": run["thread_id"],
        "interrupt_id": waiting["interrupt_id"],
        "decision": {
            "action": action,
            **({"draft_id": draft["id"], "version": draft["version"]} if draft else {}),
            **kwargs,
        },
    }


async def confirmed(client):
    state = await post(client, "start", plan_request())
    return await post(client, "resume", decision(state))


def completion(state, index=0, **kwargs):
    plan = state["goal_workspace"]["plans"][0]
    return {
        "event_id": uid(),
        "plan_id": plan["id"],
        "version": plan["version"],
        "step_id": plan["steps"][index]["id"],
        "occurred_at": datetime.now(UTC).isoformat(),
        "source": "app",
        **kwargs,
    }


async def test_contract_approve_complete_rewards_and_common_ack(api):
    app, client, _ = api
    state = await confirmed(client)
    event = completion(state)
    first = await post(client, "complete", event)
    assert (
        first["goal_workspace"]["next_step"]["step"]["id"]
        == state["goal_workspace"]["plans"][0]["steps"][1]["id"]
    )
    again = await post(client, "complete", event)
    assert again["operation"]["replayed"]
    assert len(again["goal_workspace"]["completions"]) == 1
    assert first["growth"] == 0  # Goal rewards do not masquerade as legacy pet growth.
    final = await post(client, "complete", completion(state, 1))
    assert final["goal_workspace"]["rewards"][0]["earned"] == 100
    assert final["goal_workspace"]["rewards"][0]["completed"] == 1
    effects = (await client.get("/api/effects")).json()["effects"]
    assert len(effects) == 2
    assert all(item["target"] == "app" for item in effects)
    ack = {"request_id": uid(), "status": "SUCCEEDED"}
    for _ in range(2):
        response = await client.post("/api/effects/" + effects[0]["effect_id"] + "/ack", json=ack)
        assert response.status_code == 200
        assert response.json()["status"] == "ACKNOWLEDGED"
    assert app.state.container.practice.history(state["session_id"])[0]["earned"] == 100


async def test_resume_replay_and_fingerprint(api):
    _, client, _ = api
    body = plan_request()
    waiting = await post(client, "start", body)
    again = await post(client, "start", body)
    assert again["goal_workspace"]["run"] == waiting["goal_workspace"]["run"]
    choose = decision(waiting)
    await post(client, "resume", choose)
    replay = await post(client, "resume", choose)
    assert replay["operation"]["replayed"]
    assert len(replay["goal_workspace"]["plans"]) == 1
    changed = await client.post(
        "/api/goals/resume", json={**choose, "decision": {**choose["decision"], "action": "cancel"}}
    )
    assert changed.status_code == 409


async def test_topic_and_invalid_interrupt(api):
    _, client, _ = api
    state = await post(client, "start", plan_request(tasks=[]))
    wait = state["goal_workspace"]["run"]["interrupts"][0]
    assert wait["kind"] == "topic_choice"
    choose = decision(state, "select", topic_id=wait["topics"][0]["id"])
    wrong = await client.post(
        "/api/goals/resume", json={**choose, "request_id": uid(), "interrupt_id": "old"}
    )
    assert wrong.status_code == 409
    state = await post(client, "resume", choose)
    assert state["goal_workspace"]["run"]["interrupts"][0]["kind"] == "plan_approval"


async def test_calendar_change_requires_new_confirmation(api):
    _, client, _ = api
    state = await post(client, "start", plan_request())
    start = datetime.now(UTC) + timedelta(days=1)
    await post(
        client,
        "calendar",
        {
            "request_id": uid(),
            "event_id": "appointment",
            "window": {
                "start": start.isoformat(),
                "end": (start + timedelta(minutes=30)).isoformat(),
            },
        },
    )
    state = await post(client, "resume", decision(state))
    prompt = state["goal_workspace"]["run"]["interrupts"][0]
    assert prompt["reason"] == "CALENDAR_CHANGED" and "일정이 바뀌" in prompt["guidance"]
    assert not state["goal_workspace"]["plans"]


async def test_completion_owner_time_and_order(api):
    _, client, _ = api
    state = await confirmed(client)
    too_early = completion(state, occurred_at=(datetime.now(UTC) - timedelta(days=1)).isoformat())
    assert (await client.post("/api/goals/complete", json=too_early)).status_code == 409
    assert (await client.post("/api/goals/complete", json=completion(state, 1))).status_code == 409
    other = (await client.post("/api/sessions")).json()
    client.headers["Authorization"] = "Bearer " + other["access_token"]
    assert (await client.post("/api/goals/complete", json=completion(state))).status_code == 409


async def test_support_cancels_effects_and_invalidates_pending_run(api):
    _, client, _ = api
    waiting = await post(client, "start", plan_request())
    old_choice = decision(waiting)
    help_response = await client.post("/api/events", json={"event_id": uid(), "kind": "help"})
    state = help_response.json()
    assert state["support_hold"]
    returned = await post(
        client,
        "support-return",
        {
            "request_id": uid(),
            "support_epoch": state["goal_workspace"]["support_epoch"],
            "message": "괜찮아요. 새 계획을 정하고 싶어요.",
        },
    )
    assert not returned["support_hold"]
    assert returned["goal_workspace"]["run"] is None
    assert (await client.post("/api/goals/resume", json=old_choice)).status_code == 409
    next_run = await post(client, "start", plan_request())
    assert next_run["goal_workspace"]["run"]["status"] == "WAITING"


async def test_nested_profile_risk_uses_common_support(api):
    _, client, _ = api
    state = await post(client, "start", plan_request(profile={"values": ["죽고 싶어요"]}))
    assert state["support_hold"]
    assert not state["goal_workspace"]["plans"]


async def test_restart_restores_approval_and_request_receipts(tmp_path):
    app = create_app(Settings(data_dir=tmp_path))
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        credentials = (await client.post("/api/sessions")).json()
        client.headers["Authorization"] = "Bearer " + credentials["access_token"]
        await finish_onboarding(client)
        waiting = await post(client, "start", plan_request())
    app2 = create_app(Settings(data_dir=tmp_path))
    async with (
        app2.router.lifespan_context(app2),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app2), base_url="http://test"
        ) as client,
    ):
        client.headers["Authorization"] = "Bearer " + credentials["access_token"]
        restored = (await client.get("/api/state")).json()
        assert restored["goal_workspace"]["run"] == waiting["goal_workspace"]["run"]
        state = await post(client, "resume", decision(restored))
        assert len(state["goal_workspace"]["plans"]) == 1
        assert (await client.delete("/api/session")).status_code == 204
        assert not app2.state.container.goals.connection.execute("SELECT * FROM drafts").fetchall()


async def test_recover_receipt_after_checkpoint_advanced(api):
    app, client, credentials = api
    waiting = await post(client, "start", plan_request())
    choose = decision(waiting)
    await post(client, "resume", choose)
    # A response-loss retry must not apply the approval to a subsequent interrupt.
    app.state.container.goals.connection.execute(
        "UPDATE host_requests SET response=NULL WHERE user=? AND id=?",
        (credentials["session_id"], choose["request_id"]),
    )
    again = await post(client, "resume", choose)
    assert len(again["goal_workspace"]["plans"]) == 1


async def test_return_after_response_loss_does_not_clear_new_support(api):
    app, client, creds = api
    first = (await client.post("/api/events", json={"event_id": uid(), "kind": "help"})).json()
    body = {
        "request_id": uid(),
        "support_epoch": first["goal_workspace"]["support_epoch"],
        "message": "괜찮아요. 다시 시작할게요.",
    }
    await post(client, "support-return", body)
    app.state.container.goals.connection.execute(
        "UPDATE host_requests SET response=NULL WHERE user=? AND id=?",
        (creds["session_id"], body["request_id"]),
    )
    await client.post("/api/events", json={"event_id": uid(), "kind": "help"})
    retry = await post(client, "support-return", body)
    assert retry["support_hold"]
