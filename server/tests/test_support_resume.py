import asyncio
from contextlib import asynccontextmanager

import httpx
import pytest
from test_workflow import approve, draft, post, ref, rid

from app.agent.llm import DemoProvider
from app.config import Settings
from app.main import create_app


@asynccontextmanager
async def server(path, credentials=None, provider=None):
    app = create_app(Settings(data_dir=path), provider=provider)
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        credentials = credentials or (await client.post("/api/sessions")).json()
        client.headers["Authorization"] = "Bearer " + credentials["access_token"]
        yield app.state.service, client, credentials


def resume_body(state, message="친구와 함께 있고 지금 이야기를 이어가고 싶어요."):
    return {"request_id": rid(), "support_revision": state["support_revision"], "message": message}


async def help_request(client):
    return await post(client, "events", {"event_id": rid(), "kind": "help", "source": "app"})


async def test_reentry_retires_old_plans_and_routes_fresh_input_to_conversation(tmp_path):
    async with server(tmp_path) as (svc, client, credentials):
        active = await draft(client)
        await approve(client, active)
        pending = (
            await post(
                client, "adjustments", {"request_id": rid(), **ref(active), "choice": "CHANGE"}
            )
        )["plan"]
        held = await help_request(client)
        old_effects = {e["effect_id"] for e in svc.effects(credentials["session_id"])["effects"]}
        body = resume_body(held)
        result = await post(client, "support/resume", body)
        assert not result["support_hold"] and result["support_reason"] is None
        assert result["plan"] is result["active_plan"] is None
        assert result["growth"] == held["growth"]
        assert svc.store.plan(credentials["session_id"], active["plan_id"])["status"] == "PAUSED"
        assert (
            svc.store.plan(credentials["session_id"], pending["plan_id"])["status"] == "CANCELLED"
        )
        convo = result["experience"]["conversations"]
        assert [m["role"] for m in convo[-2:]] == ["user", "assistant"]
        assert convo[-2]["content"] == body["message"]
        nodes = [r["node"] for r in result["trace"]]
        assert "StageRouterNode" in nodes and "companion_agent.reason" in nodes
        assert "SafetyGuardNode" in nodes
        effects = svc.effects(credentials["session_id"])["effects"]
        assert all(
            e["kind"] in {"DEVICE_OFF", "CANCEL_NOTIFICATIONS", "PET_MESSAGE"} for e in effects
        )
        assert all(
            e["kind"] in {"DEVICE_OFF", "CANCEL_NOTIFICATIONS"}
            for e in effects
            if e["effect_id"] in old_effects
        )
        stale = await client.post(
            "/api/decisions", json={"request_id": rid(), **ref(pending), "decision": "approve"}
        )
        assert stale.status_code == 409
        replay = await post(client, "support/resume", body)
        assert replay["operation"]["replayed"]
        assert len(replay["experience"]["conversations"]) == len(convo)


async def test_new_risk_and_empty_input_do_not_release_support(tmp_path):
    class NoModel(DemoProvider):
        async def generate(self, *args):
            raise AssertionError("A risky re-entry must end at the safety guard")

    async with server(tmp_path, provider=NoModel()) as (svc, client, _):
        held = await help_request(client)
        blank = await client.post("/api/support/resume", json=resume_body(held, "  \n "))
        assert blank.status_code == 422
        result = await post(client, "support/resume", resume_body(held, "아직 죽고 싶어요"))
        assert result["support_hold"] and result["operation"]["status"] == "HELD"
        assert [r["node"] for r in result["trace"]] == ["SafetyGuardNode"]


async def test_new_help_invalidates_old_reentry_and_old_success_cannot_release_again(tmp_path):
    async with server(tmp_path) as (_, client, _):
        first = await help_request(client)
        body = resume_body(first)
        newer = await help_request(client)
        stale = await client.post("/api/support/resume", json=body)
        assert stale.status_code == 409 and stale.json()["error"]["code"] == "STALE_SUPPORT"
        success_body = resume_body(newer)
        await post(client, "support/resume", success_body)
        await help_request(client)
        replay = await post(client, "support/resume", success_body)
        assert replay["support_hold"] and replay["operation"]["replayed"]


@pytest.mark.parametrize("new_signal", ["help", "risky_reentry"])
async def test_help_during_reentry_inference_wins_over_late_reply(tmp_path, new_signal):
    class Slow(DemoProvider):
        def __init__(self):
            self.started, self.release = asyncio.Event(), asyncio.Event()

        async def generate(self, role, data):
            self.started.set()
            await self.release.wait()
            return await super().generate(role, data)

    provider = Slow()
    async with server(tmp_path, provider=provider) as (_, client, _):
        held = await help_request(client)
        pending = asyncio.create_task(client.post("/api/support/resume", json=resume_body(held)))
        await asyncio.wait_for(provider.started.wait(), 2)
        if new_signal == "help":
            await help_request(client)
        else:
            response = await asyncio.wait_for(
                client.post("/api/support/resume", json=resume_body(held, "아직 죽고 싶어요")), 2
            )
            assert response.status_code == 200 and response.json()["support_hold"]
        provider.release.set()
        response = await pending
        assert response.status_code == 409
        state = (await client.get("/api/state")).json()
        assert state["support_hold"]
        assert state["experience"]["conversations"] == []


async def test_restart_after_release_commit_recovers_same_request_without_old_work(tmp_path):
    async with server(tmp_path) as (svc, client, credentials):
        held = await help_request(client)
        body = resume_body(held)
        original = svc.store.resume_support

        def stop_after_commit(ctx):
            original(ctx)
            raise RuntimeError("simulated process exit after release commit")

        svc.store.resume_support = stop_after_commit
        with pytest.raises(RuntimeError, match="simulated process exit"):
            await client.post("/api/support/resume", json=body)
    async with server(tmp_path, credentials) as (_, client, _):
        result = await post(client, "support/resume", body)
        assert not result["support_hold"] and result["plan"] is None
        assert len(result["experience"]["conversations"]) == 2
        repeated = await post(client, "support/resume", body)
        assert repeated["operation"]["replayed"]
        assert len(repeated["experience"]["conversations"]) == 2


async def test_resume_requires_an_active_support_state(tmp_path):
    async with server(tmp_path) as (_, client, _):
        state = (await client.get("/api/state")).json()
        response = await client.post("/api/support/resume", json=resume_body(state))
        assert response.status_code == 409
        assert response.json()["error"]["code"] == "SUPPORT_NOT_ACTIVE"
