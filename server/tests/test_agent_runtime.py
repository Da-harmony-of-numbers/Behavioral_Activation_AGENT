"""Inference budgets and read-tool decisions, without an external model account."""

import asyncio
from copy import deepcopy
from types import SimpleNamespace

import pytest

from app.agent.budget import ExecutionBudget
from app.agent.llm import DECISION_SCHEMAS, SCHEMAS, AnthropicProvider, invoke_model
from app.db import Database
from app.errors import DomainError
from app.store import Store

CHAT_OUTPUT = {"content": "지금 가능한 작은 행동을 골라볼까요?", "offer_adjustment": False}
READ_CALL = {"id": "read-1", "name": "read_public_state", "args": {}}


class ScriptedProvider:
    def __init__(self, outputs):
        self.outputs = outputs
        self.calls = []

    async def generate(self, role, data):
        self.calls.append((role, deepcopy(data)))
        return deepcopy(self.outputs[min(len(self.calls) - 1, len(self.outputs) - 1)])


@pytest.fixture
def context(tmp_path):
    db = Database(tmp_path)
    sid = Store(db, "demo").create_session()["session_id"]
    return SimpleNamespace(
        service=SimpleNamespace(db=db, provider=ScriptedProvider([CHAT_OUTPUT])),
        session_id=sid,
        request_id="runtime-request",
        calls=0,
        roles={},
        budget=ExecutionBudget(),
    )


async def test_shared_budget_limits_concurrency_to_two():
    budget = ExecutionBudget()
    started = asyncio.Barrier(3)
    release = asyncio.Event()
    third_attempted = asyncio.Event()
    third_entered = asyncio.Event()
    active = 0
    peak = 0

    async def worker(name, initial):
        nonlocal active, peak
        if not initial:
            third_attempted.set()
        async with budget.slot(name):
            active += 1
            peak = max(peak, active)
            try:
                if initial:
                    await started.wait()
                    await release.wait()
                else:
                    third_entered.set()
            finally:
                active -= 1

    # Barriers keep both slots occupied before a third request attempts entry.
    async with asyncio.timeout(2), asyncio.TaskGroup() as tasks:
        tasks.create_task(worker("values", True))
        tasks.create_task(worker("review", True))
        await started.wait()
        tasks.create_task(worker("planner", False))
        await third_attempted.wait()
        assert not third_entered.is_set()
        assert budget.calls == 2
        release.set()
    assert third_entered.is_set()
    assert peak == 2 and active == 0 and budget.calls == 3


async def test_budget_counts_task_and_request_limits_without_refunding_calls():
    budget = ExecutionBudget()
    for _ in range(2):
        async with budget.slot("values"):
            pass
    with pytest.raises(DomainError) as exhausted:
        async with budget.slot("values"):
            pytest.fail("A third attempt for the same task must not run")
    assert exhausted.value.code == "MODEL_BUDGET_EXCEEDED"
    assert exhausted.value.status == 503 and budget.calls == 2
    for task in ("review", "planner", "chat", "other"):
        async with budget.slot(task):
            pass
    with pytest.raises(DomainError) as exhausted:
        async with budget.slot("seventh"):
            pytest.fail("A seventh request attempt must not run")
    assert exhausted.value.code == "MODEL_BUDGET_EXCEEDED"
    assert budget.calls == 6 and "seventh" not in budget.task_calls


async def test_tool_selection_and_final_answer_share_task_budget(context):
    provider = context.service.provider = ScriptedProvider(
        [{"tool_calls": [READ_CALL]}, CHAT_OUTPUT]
    )
    tools = ["read_public_state"]
    first = await invoke_model(context, "chat", {}, tools=tools, task_id="companion")
    assert first == {"tool_calls": [READ_CALL]}
    final = await invoke_model(
        context,
        "chat",
        {"tool_results": {"read_public_state": {"plan": None}}},
        tools=tools,
        task_id="companion",
        finalize=True,
    )
    assert final == CHAT_OUTPUT
    assert context.budget.task_calls == {"companion": 2}
    assert provider.calls[0][1]["_agent_finalize"] is False
    assert provider.calls[1][1]["_agent_finalize"] is True
    with pytest.raises(DomainError) as exhausted:
        await invoke_model(
            context, "chat", {"message": "다시"}, tools=tools, task_id="companion", finalize=True
        )
    assert exhausted.value.code == "MODEL_BUDGET_EXCEEDED"
    assert len(provider.calls) == 2


async def test_validated_cache_survives_retry_without_consuming_budget(context):
    provider = context.service.provider
    result = await invoke_model(context, "chat", {"message": "안녕"}, task_id="chat-1")
    # An HTTP retry has a new runtime budget but the same request and task IDs.
    context.budget = ExecutionBudget()
    context.calls = 0
    repeated = await invoke_model(context, "chat", {"message": "안녕"}, task_id="chat-1")
    assert repeated == result == CHAT_OUTPUT
    assert context.budget.calls == context.calls == 0
    assert len(provider.calls) == 1
    await invoke_model(context, "chat", {"message": "안녕"}, task_id="chat-2")
    assert context.budget.calls == 1 and len(provider.calls) == 2


@pytest.mark.parametrize(
    ("output", "finalize"),
    [
        ({"tool_calls": [{**READ_CALL, "name": "save_plan"}]}, False),
        ({"tool_calls": [{**READ_CALL, "args": {"session_id": "other-user"}}]}, False),
        ({"tool_calls": [READ_CALL]}, True),
        ({"tool_calls": [READ_CALL, READ_CALL]}, False),
        ({"tool_calls": [READ_CALL], "output": CHAT_OUTPUT}, False),
    ],
    ids=["unlisted-tool", "untrusted-arguments", "final-turn", "duplicate-call", "two-actions"],
)
async def test_rejects_unauthorized_tool_decisions_without_caching(context, output, finalize):
    provider = context.service.provider = ScriptedProvider([output])
    with pytest.raises(DomainError) as invalid:
        await invoke_model(
            context,
            "chat",
            {},
            tools=["read_public_state"],
            task_id="companion",
            finalize=finalize,
        )
    assert invalid.value.code == "MODEL_ERROR" and invalid.value.status == 503
    assert len(provider.calls) == context.budget.calls == 2
    assert context.service.db.rows("SELECT * FROM model_outputs") == []


async def test_invalid_output_retry_consumes_same_task_budget(context):
    provider = context.service.provider = ScriptedProvider([{"content": ""}, CHAT_OUTPUT])
    assert await invoke_model(context, "chat", {}, task_id="companion") == CHAT_OUTPUT
    assert len(provider.calls) == 2
    assert context.budget.task_calls == {"companion": 2}


async def test_per_call_timeout_cancels_provider_and_releases_slot(context):
    class HangingProvider:
        calls = 0
        canceled = 0

        async def generate(self, role, data):
            self.calls += 1
            try:
                await asyncio.Event().wait()
            finally:
                self.canceled += 1

    provider = context.service.provider = HangingProvider()
    context.budget = ExecutionBudget(max_concurrent=1, call_timeout_seconds=0.01)
    async with asyncio.timeout(2):
        with pytest.raises(DomainError) as timed_out:
            await invoke_model(context, "chat", {}, task_id="hanging")
        assert timed_out.value.code == "MODEL_TIMEOUT" and timed_out.value.status == 504
        assert provider.calls == provider.canceled == 2
        # Both timed-out attempts have relinquished the single execution slot.
        async with context.budget.slot("next"):
            pass


async def test_request_deadline_includes_waiting_for_execution_slot():
    budget = ExecutionBudget(max_concurrent=1, timeout_seconds=0.02)
    first_entered = asyncio.Event()
    second_attempted = asyncio.Event()

    async def first():
        with pytest.raises(DomainError) as timed_out:
            async with budget.slot("first"):
                first_entered.set()
                await asyncio.Event().wait()
        assert timed_out.value.code == "MODEL_TIMEOUT"

    async def second():
        await first_entered.wait()
        second_attempted.set()
        with pytest.raises(DomainError) as timed_out:
            async with budget.slot("waiting"):
                pytest.fail("A queued attempt must share the expired request deadline")
        assert timed_out.value.code == "MODEL_TIMEOUT"

    async with asyncio.timeout(2), asyncio.TaskGroup() as tasks:
        tasks.create_task(first())
        tasks.create_task(second())
        await second_attempted.wait()
    assert budget.calls == 1 and "waiting" not in budget.task_calls


async def test_canceling_running_and_waiting_tasks_does_not_leak_slots():
    budget = ExecutionBudget(max_concurrent=1)
    holding = asyncio.Event()
    waiting = asyncio.Event()

    async def holder():
        async with budget.slot("running"):
            holding.set()
            await asyncio.Event().wait()

    async def waiter():
        waiting.set()
        async with budget.slot("waiting"):
            pytest.fail("The waiting attempt must remain outside the occupied slot")

    async with asyncio.timeout(2), asyncio.TaskGroup() as tasks:
        running = tasks.create_task(holder())
        await holding.wait()
        queued = tasks.create_task(waiter())
        await waiting.wait()
        queued.cancel()
        with pytest.raises(asyncio.CancelledError):
            await queued
        running.cancel()
        with pytest.raises(asyncio.CancelledError):
            await running
        async with budget.slot("next"):
            pass
    assert budget.task_calls == {"running": 1, "next": 1}


@pytest.mark.parametrize("finalize", [False, True], ids=["tool-selection", "final-answer"])
async def test_anthropic_adapter_uses_role_specific_turn_schema_without_network(finalize):
    calls = []
    expected_schema = SCHEMAS["chat"] if finalize else DECISION_SCHEMAS["chat"]
    scripted = CHAT_OUTPUT if finalize else {"tool_calls": [READ_CALL]}

    class FakeModel:
        def with_structured_output(self, schema, **options):
            calls.append((schema, options))

            async def respond(messages):
                calls.append(messages)
                return {"parsed": schema.model_validate(scripted), "parsing_error": None}

            return SimpleNamespace(ainvoke=respond)

    # Bypass SDK construction so no key, transport, or provider endpoint is used.
    provider = AnthropicProvider.__new__(AnthropicProvider)
    provider.model = FakeModel()
    output = await provider.generate(
        "chat",
        {"message": "안녕", "_agent_tools": ["read_public_state"], "_agent_finalize": finalize},
    )
    assert calls[0] == (expected_schema, {"method": "json_schema", "include_raw": True})
    assert calls[1][0][0] == "system" and "느루" in calls[1][0][1]
    assert calls[1][1][0] == "human" and "read_public_state" in calls[1][1][1]
    if finalize:
        assert output == CHAT_OUTPUT
    else:
        assert output["tool_calls"] == [READ_CALL] and output["output"] is None
