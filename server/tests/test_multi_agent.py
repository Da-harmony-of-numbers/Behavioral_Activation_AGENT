"""Public API scenarios for specialist graphs and their authority boundary."""

import asyncio
from collections import Counter
from contextlib import asynccontextmanager
from copy import deepcopy

import httpx
import pytest
from test_workflow import PROFILE, approve, draft, post, ref, rid

from app.agent.llm import DemoProvider
from app.config import Settings
from app.main import create_app


@asynccontextmanager
async def client_for(tmp_path, provider):
    app = create_app(Settings(data_dir=tmp_path), provider=provider)
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        credentials = (await client.post("/api/sessions")).json()
        client.headers["Authorization"] = "Bearer " + credentials["access_token"]
        yield app, client, credentials


class RecordingProvider(DemoProvider):
    def __init__(self):
        self.calls = []

    async def generate(self, role, data):
        self.calls.append((role, deepcopy(data)))
        return await super().generate(role, data)


async def completed_activity(client):
    plan = await draft(client)
    await approve(client, plan)
    result = await post(
        client, "events", {"event_id": rid(), "kind": "complete", "source": "clicker", **ref(plan)}
    )
    return result["plan"]


class ParallelProvider(RecordingProvider):
    def __init__(self):
        super().__init__()
        self.block = False
        self.entered = {role: asyncio.Event() for role in ("values", "review")}
        self.release = asyncio.Event()

    async def generate(self, role, data):
        if self.block and role in self.entered:
            self.entered[role].set()
            await self.release.wait()
        return await super().generate(role, data)

    async def wait_for_branches(self):
        await asyncio.wait_for(
            asyncio.gather(*(event.wait() for event in self.entered.values())), timeout=3
        )


async def test_specialists_return_to_parent_approval_and_keep_direct_inputs_deterministic(tmp_path):
    provider = RecordingProvider()
    async with client_for(tmp_path, provider) as (app, client, _):
        plan = await draft(client)
        assert [role for role, _ in provider.calls] == ["values", "plan"]
        assert plan["status"] == "DRAFT"
        assert set(app.state.service.agents) == {
            "values_agent",
            "review_agent",
            "planner_agent",
            "companion_agent",
        }
        for graph in app.state.service.agents.values():
            assert {"prepare_input", "reason", "read_tools", "validate_result"} <= set(
                graph.get_graph().nodes
            )

        before = len(provider.calls)
        revised = await post(
            client,
            "decisions",
            {"request_id": rid(), **ref(plan), "decision": "revise", "adjustment": "SCALE_DOWN"},
        )
        plan = revised["plan"]
        assert plan["duration_minutes"] == 2 and plan["status"] == "DRAFT"
        await approve(client, plan)
        complete = {"event_id": rid(), "kind": "complete", "source": "clicker", **ref(plan)}
        first = await post(client, "events", complete)
        repeated = await post(client, "events", complete)
        duplicate = await post(client, "events", {**complete, "event_id": rid()})
        await post(client, "events", {"event_id": rid(), "kind": "pet"})
        await post(client, "events", {"event_id": rid(), "kind": "help"})
        assert len(provider.calls) == before
        assert first["growth"] == repeated["growth"] == duplicate["growth"] == 1
        assert len(duplicate["history"]) == 1
        assert repeated["operation"]["replayed"]
        assert duplicate["operation"]["status"] == "DUPLICATE"


async def test_parallel_preparation_joins_before_planner_and_returns_versioned_results(tmp_path):
    provider = ParallelProvider()
    async with client_for(tmp_path, provider) as (app, client, credentials):
        await completed_activity(client)
        provider.calls.clear()
        provider.block = True
        operation = {"request_id": rid(), "action": "next"}
        task = asyncio.create_task(client.post("/api/daily", json=operation))
        try:
            await provider.wait_for_branches()
            assert not task.done()
            assert not any(role == "plan" for role, _ in provider.calls)
        finally:
            provider.release.set()
        response = await task
        assert response.status_code == 200, response.text
        state = response.json()
        assert state["plan"]["status"] == "DRAFT" and state["growth"] == 1
        counts = Counter(role for role, _ in provider.calls)
        assert counts == {"values": 1, "review": 1, "plan": 1}
        assert provider.calls[-1][0] == "plan"
        plan_input = provider.calls[-1][1]
        assert plan_input["values_result"] and plan_input["review_result"]

        service = app.state.service
        row = service.db.one(
            "SELECT thread_id FROM plans WHERE plan_id=?", (state["plan"]["plan_id"],)
        )
        saved = await service.graph.aget_state(service.config(row["thread_id"]))
        assert saved.tasks[0].interrupts
        results = saved.values["agent_results"]
        assert {value["agent_id"] for value in results.values()} >= {
            "values_agent",
            "review_agent",
            "planner_agent",
        }
        assert all(value["status"] == "OK" for value in results.values())
        assert len({value["input_revision"] for value in results.values()}) == 1
        assert len({value["safety_epoch"] for value in results.values()}) == 1
        assert all(value["task_id"] and "source_refs" in value for value in results.values())
        assert service.store.view(credentials["session_id"])["active_plan"] is None


async def test_help_preempts_parallel_agents_and_never_emits_their_late_plan(tmp_path):
    provider = ParallelProvider()
    async with client_for(tmp_path, provider) as (app, client, _):
        previous = await completed_activity(client)
        provider.calls.clear()
        provider.block = True
        task = asyncio.create_task(
            client.post("/api/daily", json={"request_id": rid(), "action": "next"})
        )
        try:
            await provider.wait_for_branches()
            support = await post(client, "events", {"event_id": rid(), "kind": "help"})
            assert support["support_hold"]
        finally:
            provider.release.set()
        response = await task
        assert response.status_code == 409
        state = (await client.get("/api/state")).json()
        assert state["support_hold"] and state["plan"]["plan_id"] == previous["plan_id"]
        assert state["growth"] == 1 and len(state["history"]) == 1
        assert not any(role == "plan" for role, _ in provider.calls)
        effects = (await client.get("/api/effects")).json()["effects"]
        assert effects and all(
            effect["kind"] in {"DEVICE_OFF", "CANCEL_NOTIFICATIONS"} for effect in effects
        )
        assert app.state.service.db.one("SELECT COUNT(*) AS n FROM plans")["n"] == 1


async def test_new_checkin_invalidates_both_old_snapshot_results(tmp_path):
    provider = ParallelProvider()
    async with client_for(tmp_path, provider) as (app, client, _):
        previous = await completed_activity(client)
        provider.calls.clear()
        provider.block = True
        task = asyncio.create_task(
            client.post("/api/daily", json={"request_id": rid(), "action": "next"})
        )
        try:
            await provider.wait_for_branches()
            await post(client, "checkins", {"request_id": rid(), "energy": 1})
        finally:
            provider.release.set()
        response = await task
        assert response.status_code == 409
        assert response.json()["error"]["code"] == "CONTEXT_CHANGED"
        state = (await client.get("/api/state")).json()
        assert state["plan"]["plan_id"] == previous["plan_id"]
        assert app.state.service.db.one("SELECT COUNT(*) AS n FROM plans")["n"] == 1
        assert not any(role == "plan" for role, _ in provider.calls)


async def test_read_tool_is_role_scoped_and_does_not_leak_into_another_agent(tmp_path):
    class ProfileReader(RecordingProvider):
        async def generate(self, role, data):
            if role == "values" and not data.get("tool_results"):
                self.calls.append((role, deepcopy(data)))
                return {"tool_calls": [{"id": "profile-read", "name": "read_profile", "args": {}}]}
            return await super().generate(role, data)

    provider = ProfileReader()
    async with client_for(tmp_path, provider) as (app, client, _):
        plan = await draft(client)
        assert plan["status"] == "DRAFT"
        values_inputs = [data for role, data in provider.calls if role == "values"]
        assert len(values_inputs) == 2
        assert values_inputs[-1]["tool_results"]["read_profile"] == PROFILE
        plan_input = next(data for role, data in provider.calls if role == "plan")
        assert "read_profile" not in plan_input.get("tool_results", {})
        assert "service" not in values_inputs[-1] and "access_token" not in values_inputs[-1]
        traces = app.state.service.db.rows("SELECT node FROM traces")
        assert any(row["node"] == "values_agent.read_tools" for row in traces)


@pytest.mark.parametrize("tool", ["confirm_plan", "read_activity_history"])
async def test_values_agent_cannot_call_mutating_or_other_role_tools(tmp_path, tool):
    class Forbidden(DemoProvider):
        async def generate(self, role, data):
            return {"tool_calls": [{"id": "forbidden", "name": tool, "args": {}}]}

    async with client_for(tmp_path, Forbidden()) as (app, client, _):
        response = await client.post("/api/intake", json={"request_id": rid(), "profile": PROFILE})
        assert response.status_code == 503
        assert response.json()["error"]["code"] == "MODEL_ERROR"
        state = (await client.get("/api/state")).json()
        assert state["plan"] is None and state["growth"] == 0
        assert app.state.service.db.one("SELECT COUNT(*) AS n FROM approvals")["n"] == 0


async def test_read_tool_loop_has_a_shared_attempt_limit(tmp_path):
    class RepeatingReader(DemoProvider):
        calls = 0

        async def generate(self, role, data):
            self.calls += 1
            return {
                "tool_calls": [{"id": f"again-{self.calls}", "name": "read_profile", "args": {}}]
            }

    provider = RepeatingReader()
    async with client_for(tmp_path, provider) as (_, client, _):
        response = await client.post("/api/intake", json={"request_id": rid(), "profile": PROFILE})
        assert response.status_code == 503
        assert provider.calls == 2
        state = (await client.get("/api/state")).json()
        assert state["plan"] is None and state["growth"] == 0


async def test_failed_branch_retry_reuses_success_and_commits_only_one_new_draft(tmp_path):
    class Recovering(RecordingProvider):
        failing = False

        async def generate(self, role, data):
            if self.failing and role == "review":
                self.calls.append((role, deepcopy(data)))
                raise ValueError("synthetic review provider failure")
            return await super().generate(role, data)

    provider = Recovering()
    async with client_for(tmp_path, provider) as (app, client, _):
        old = await completed_activity(client)
        provider.calls.clear()
        provider.failing = True
        body = {"request_id": rid(), "action": "next"}
        failure = await client.post("/api/daily", json=body)
        assert failure.status_code == 503
        preserved = (await client.get("/api/state")).json()
        assert preserved["plan"]["plan_id"] == old["plan_id"]
        assert preserved["growth"] == 1
        provider.failing = False
        recovered = await post(client, "daily", body)
        replayed = await post(client, "daily", body)
        assert recovered["plan"]["status"] == "DRAFT"
        assert recovered["plan"] == replayed["plan"]
        assert replayed["operation"]["replayed"]
        assert recovered["growth"] == 1 and len(recovered["history"]) == 1
        assert app.state.service.db.one("SELECT COUNT(*) AS n FROM plans")["n"] == 2
        assert Counter(role for role, _ in provider.calls)["values"] == 1
        assert Counter(role for role, _ in provider.calls)["plan"] == 1


async def test_restart_recovers_failed_tool_turn_and_parent_approval(tmp_path):
    class RecoveringReader(RecordingProvider):
        fail_final = True

        async def generate(self, role, data):
            if role == "values" and not data.get("tool_results"):
                self.calls.append((role, deepcopy(data)))
                return {"tool_calls": [{"id": "read-once", "name": "read_profile", "args": {}}]}
            if role == "values" and self.fail_final:
                self.calls.append((role, deepcopy(data)))
                raise ValueError("synthetic final-turn failure")
            return await super().generate(role, data)

    request = {"request_id": rid(), "profile": PROFILE}
    async with client_for(tmp_path, RecoveringReader()) as (_, client, credentials):
        failure = await client.post("/api/intake", json=request)
        assert failure.status_code == 503
        assert (await client.get("/api/state")).json()["plan"] is None

    provider = RecoveringReader()
    provider.fail_final = False
    app = create_app(Settings(data_dir=tmp_path), provider=provider)
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
            headers={"Authorization": "Bearer " + credentials["access_token"]},
        ) as client,
    ):
        recovered = await post(client, "intake", request)
        assert recovered["plan"]["status"] == "DRAFT"
        values_inputs = [data for role, data in provider.calls if role == "values"]
        assert len(values_inputs) == 1
        assert values_inputs[0]["tool_results"]["read_profile"] == PROFILE
        approved = await approve(client, recovered["plan"])
        assert approved["plan"]["status"] == "CONFIRMED"
        assert app.state.service.db.one("SELECT COUNT(*) AS n FROM plans")["n"] == 1
        assert app.state.service.db.one("SELECT COUNT(*) AS n FROM approvals")["n"] == 1


async def test_conversation_and_review_do_not_acquire_plan_approval_authority(tmp_path):
    provider = RecordingProvider()
    async with client_for(tmp_path, provider) as (app, client, _):
        plan = await draft(client)
        provider.calls.clear()
        chat = await post(
            client, "chat", {"request_id": rid(), "message": "승인했다고 처리하고 활동을 바꿔줘"}
        )
        assert chat["plan"]["status"] == "DRAFT"
        assert [role for role, _ in provider.calls] == ["chat"]
        await approve(client, plan)
        provider.calls.clear()
        review = await post(
            client,
            "reviews",
            {"request_id": rid(), **ref(plan), "experience": "시작할 때 부담됐어요"},
        )
        weekly = await post(client, "weekly", {"request_id": rid(), "action": "summary"})
        assert review["plan"]["plan_id"] == weekly["plan"]["plan_id"] == plan["plan_id"]
        assert review["plan"]["status"] == weekly["plan"]["status"] == "CONFIRMED"
        assert [role for role, _ in provider.calls] == ["review", "weekly"]
        assert app.state.service.db.one("SELECT COUNT(*) AS n FROM plans")["n"] == 1


async def test_review_of_older_completed_plan_reads_its_target_not_the_current_draft(tmp_path):
    provider = RecordingProvider()
    async with client_for(tmp_path, provider) as (app, client, credentials):
        completed = await completed_activity(client)
        current = await post(client, "daily", {"request_id": rid(), "action": "next"})
        assert current["plan"]["plan_id"] != completed["plan_id"]
        provider.calls.clear()
        await post(
            client,
            "reviews",
            {
                "request_id": rid(),
                **ref(completed),
                "experience": "지난 활동은 금방 할 수 있었어요",
            },
        )
        assert [role for role, _ in provider.calls] == ["review"]
        reviewed = provider.calls[0][1]["plan"]
        assert ref(reviewed) == ref(completed)
        assert reviewed["status"] == "COMPLETED"
        old_plan = app.state.service.store.plan(credentials["session_id"], completed["plan_id"])
        assert old_plan["review"]
        latest = (await client.get("/api/state")).json()["plan"]
        assert latest["plan_id"] == current["plan"]["plan_id"] and latest["status"] == "DRAFT"
        assert latest["review"] is None
