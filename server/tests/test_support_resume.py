from contextlib import asynccontextmanager
from uuid import uuid4

import httpx

from app.config import Settings
from app.main import create_app


def rid():
    return str(uuid4())


@asynccontextmanager
async def server(path, credentials=None):
    app = create_app(Settings(data_dir=path))
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        credentials = credentials or (await client.post("/api/sessions")).json()
        client.headers["Authorization"] = "Bearer " + credentials["access_token"]
        yield app.state.service, client, credentials


async def help_request(client):
    result = await client.post(
        "/api/events", json={"event_id": rid(), "kind": "help", "source": "app"}
    )
    assert result.status_code == 200
    return result.json()


def resume_body(state, message="친구와 함께 있고 다시 시작하고 싶어요."):
    return {"request_id": rid(), "support_revision": state["support_revision"], "message": message}


async def test_support_reentry_is_code_only_and_replay_safe(tmp_path):
    async with server(tmp_path) as (_, client, _):
        held = await help_request(client)
        body = resume_body(held)
        first = await client.post("/api/support/resume", json=body)
        assert first.status_code == 200, first.text
        result = first.json()
        assert not result["support_hold"]
        assert result["plan"] is result["active_plan"] is None
        assert result["trace"] == []
        conversations = result["experience"]["conversations"]
        assert len(conversations) == 1
        assert conversations[0]["role"] == "user" and conversations[0]["content"] == body["message"]
        replay = await client.post("/api/support/resume", json=body)
        assert replay.json()["operation"]["replayed"]
        assert len(replay.json()["experience"]["conversations"]) == 1


async def test_new_risk_and_empty_input_do_not_release_support(tmp_path):
    async with server(tmp_path) as (_, client, _):
        held = await help_request(client)
        blank = await client.post("/api/support/resume", json=resume_body(held, "  \n "))
        assert blank.status_code == 422
        result = await client.post(
            "/api/support/resume", json=resume_body(held, "아직 죽고 싶어요")
        )
        assert result.status_code == 200
        assert result.json()["support_hold"]
        assert result.json()["operation"]["status"] == "HELD"


async def test_new_help_invalidates_old_reentry_and_old_success_cannot_release_again(tmp_path):
    async with server(tmp_path) as (_, client, _):
        first = await help_request(client)
        stale_body = resume_body(first)
        newer = await help_request(client)
        stale = await client.post("/api/support/resume", json=stale_body)
        assert stale.status_code == 409 and stale.json()["error"]["code"] == "STALE_SUPPORT"
        body = resume_body(newer)
        assert (await client.post("/api/support/resume", json=body)).status_code == 200
        await help_request(client)
        replay = await client.post("/api/support/resume", json=body)
        assert replay.json()["support_hold"] and replay.json()["operation"]["replayed"]


async def test_resume_requires_active_support(tmp_path):
    async with server(tmp_path) as (_, client, _):
        state = (await client.get("/api/state")).json()
        result = await client.post("/api/support/resume", json=resume_body(state))
        assert result.status_code == 409
        assert result.json()["error"]["code"] == "SUPPORT_NOT_ACTIVE"


async def test_restart_after_release_commit_recovers_same_request(tmp_path):
    async with server(tmp_path) as (service, client, credentials):
        held = await help_request(client)
        body = resume_body(held)
        original = service.store.resume_support

        def stop_after_commit(*args):
            original(*args)
            raise RuntimeError("simulated process exit")

        service.store.resume_support = stop_after_commit
        try:
            await client.post("/api/support/resume", json=body)
        except RuntimeError:
            pass
        else:
            raise AssertionError("expected simulated stop")
    async with server(tmp_path, credentials) as (_, client, _):
        result = await client.post("/api/support/resume", json=body)
        assert result.status_code == 200
        assert not result.json()["support_hold"]
        assert len(result.json()["experience"]["conversations"]) == 1
