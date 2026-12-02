from uuid import uuid4

import httpx
import pytest
from test_goal_api import plan_request, post

from app.core.config import Settings
from app.main import create_app


@pytest.fixture
async def unchecked(tmp_path):
    app = create_app(Settings(data_dir=tmp_path, care_checks=False))
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        who = (await client.post("/api/sessions")).json()
        client.headers["Authorization"] = "Bearer " + who["access_token"]
        yield client


async def test_off_plans_without_screening(unchecked):
    state = await post(unchecked, "start", plan_request())
    reasons = [i["reason"] for i in state["goal_workspace"]["run"]["interrupts"]]
    assert not {"SCREENING_REQUIRED", "CURRENT_SAFETY", "CARE_OFFER"} & set(reasons)
    assert not state["support_hold"]


async def test_off_text_does_not_open_support(unchecked):
    state = await post(
        unchecked,
        "start",
        plan_request(
            tasks=[{"id": "t", "title": "요즘 죽고 싶어요", "goal_id": "g", "minutes": 10}]
        ),
    )
    assert not state["support_hold"]


async def test_off_keeps_spinoza_chat_support(unchecked):
    state = await post(unchecked, "start", plan_request(intent="CHAT", message="요즘 죽고 싶어요"))
    assert state["support_hold"]


async def test_off_keeps_explicit_help(unchecked):
    state = await unchecked.post(
        "/api/events",
        json={"event_id": str(uuid4()), "kind": "help", "source": "app"},
    )
    assert state.status_code == 200
    assert state.json()["support_hold"]
