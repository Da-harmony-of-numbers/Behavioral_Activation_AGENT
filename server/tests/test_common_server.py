from types import SimpleNamespace
from uuid import uuid4

import httpx
import pytest

from app.config import Settings
from app.main import create_app


def rid():
    return str(uuid4())


@pytest.fixture
async def harness(tmp_path):
    app = create_app(Settings(data_dir=tmp_path))
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        credentials = (await client.post("/api/sessions")).json()
        client.headers["Authorization"] = "Bearer " + credentials["access_token"]
        yield app.state.service, client, credentials


@pytest.mark.parametrize(
    "path,body",
    [
        (
            "intake",
            {
                "profile": {
                    "values": ["health"],
                    "goal": "산책",
                    "available_minutes": 10,
                    "place": "집",
                    "energy": 2,
                }
            },
        ),
        ("daily", {}),
        ("chat", {"message": "안녕"}),
        ("decisions", {"plan_id": str(uuid4()), "plan_version": 1, "decision": "approve"}),
    ],
)
async def test_retired_workflow_is_explicitly_unavailable(harness, path, body):
    service, client, _ = harness
    response = await client.post("/api/" + path, json={"request_id": rid(), **body})
    assert response.status_code == 503, response.text
    assert response.json()["error"]["code"] == "WORKFLOW_UNAVAILABLE"
    assert service.db.one("SELECT COUNT(*) AS n FROM plans")["n"] == 0


async def test_health_state_and_checkin_still_work(harness):
    _, client, _ = harness
    assert (await client.get("/health")).status_code == 200
    body = {"request_id": rid(), "energy": 2, "mood": 3, "suggest_activity": False}
    first = await client.post("/api/checkins", json=body)
    assert first.status_code == 200, first.text
    second = await client.post("/api/checkins", json=body)
    assert second.json()["operation"]["replayed"]
    state = (await client.get("/api/state")).json()
    assert len(state["experience"]["checkins"]) == 1


async def test_checkin_with_generation_does_not_partially_apply(harness):
    service, client, _ = harness
    response = await client.post(
        "/api/checkins", json={"request_id": rid(), "energy": 2, "suggest_activity": True}
    )
    assert response.status_code == 503, response.text
    assert service.db.one("SELECT COUNT(*) AS n FROM checkins")["n"] == 0


async def test_help_and_device_pet_remain_code_paths(harness):
    _, client, _ = harness
    pet = await client.post(
        "/api/events", json={"event_id": rid(), "kind": "pet", "source": "simulator"}
    )
    assert pet.status_code == 200, pet.text
    assert pet.json()["growth"] == 0
    help_response = await client.post(
        "/api/events", json={"event_id": rid(), "kind": "help", "source": "simulator"}
    )
    assert help_response.status_code == 200, help_response.text
    assert help_response.json()["support_hold"]
    effects = await client.get("/api/effects")
    assert effects.status_code == 200


async def test_risk_input_keeps_shared_support_path(harness):
    _, client, _ = harness
    response = await client.post("/api/chat", json={"request_id": rid(), "message": "죽고 싶어요"})
    assert response.status_code == 200
    assert response.json()["support_hold"]


async def test_guided_choices_work_but_free_text_generation_is_unavailable(harness):
    _, client, _ = harness
    question = (await client.get("/api/guidance")).json()
    response = await client.post(
        "/api/guidance/answers",
        json={
            "request_id": rid(),
            "question_id": question["question_id"],
            "action": "FREE_TEXT",
            "value": "5분 산책하고 싶어요",
        },
    )
    assert response.status_code == 503, response.text


async def test_existing_approved_plan_completion_is_preserved(harness):
    service, client, credentials = harness
    sid = credentials["session_id"]
    context = SimpleNamespace(
        session_id=sid, request_id=rid(), new_plan_id=rid(), thread_id="legacy-fixture"
    )
    proposal = {
        "primary": {
            "title": "물 마시기",
            "description": "물 한 잔 마시기",
            "duration_minutes": 2,
            "place": "집",
            "burden": 1,
            "value": "health",
            "rationale": "몸 돌보기",
        },
        "alternatives": [],
    }
    # Seed a previously approved record through existing storage operations.
    reference = service.store.save_draft(context, service.store.context(sid), proposal)
    context.request_id = rid()
    service.store.confirm(context, service.store.context(sid), {**reference, "decision": "approve"})
    event = {"event_id": rid(), "kind": "complete", "source": "simulator", **reference}
    first = await client.post("/api/events", json=event)
    assert first.status_code == 200, first.text
    replay = await client.post("/api/events", json=event)
    assert replay.status_code == 200
    assert first.json()["growth"] == replay.json()["growth"] == 1
    assert len(replay.json()["history"]) == 1


async def test_session_delete_and_auth(harness):
    service, client, credentials = harness
    assert (await client.delete("/api/session")).status_code == 204
    assert (await client.get("/api/state")).status_code == 401
    assert (
        service.db.one("SELECT * FROM sessions WHERE session_id=?", (credentials["session_id"],))
        is None
    )
