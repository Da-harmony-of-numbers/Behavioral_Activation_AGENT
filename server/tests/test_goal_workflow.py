import asyncio
import copy
from datetime import UTC, datetime, timedelta

import pytest
from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver
from pydantic import ValidationError

from goal_workflow import DemoRoles, GoalWorkflow, SQLiteStore
from goal_workflow.graph import allocate
from goal_workflow.models import GoalRequest, Proposal
from goal_workflow.store import Conflict


def request(**changes):
    start = datetime.now(UTC).replace(microsecond=0) + timedelta(hours=2)
    return {
        "request_id": "r1",
        "profile": {"values": ["배움"], "routines": ["저녁 산책"]},
        "goals": [
            {"id": "m", "title": "발표 준비", "period": "monthly"},
            {"id": "w", "title": "자료 정리", "period": "weekly", "parent_id": "m"},
            {"id": "d", "title": "요약 작성", "period": "daily", "parent_id": "w"},
        ],
        "tasks": [{"id": "t1", "title": "발표 자료 읽기", "minutes": 30, "goal_id": "d"}],
        "windows": [{"start": start.isoformat(), "end": (start + timedelta(hours=2)).isoformat()}],
        **changes,
    }


@pytest.fixture
async def env(tmp_path):
    store = SQLiteStore(tmp_path / "app.db")
    async with AsyncSqliteSaver.from_conn_string(str(tmp_path / "checkpoints.db")) as cp:
        flow = GoalWorkflow(
            store, cp, DemoRoles(), safety_check=lambda x: x.get("message") == "SUPPORT_TEST"
        )
        yield store, flow, cp
    store.close()


def approval(view, action="approve", **extra):
    draft = view["interrupts"][0]["draft"]
    return {"action": action, "draft_id": draft["id"], "version": draft["version"], **extra}


async def confirmed(flow, req=None):
    view = await flow.start("u", req or request())
    return await flow.resume("u", view["thread_id"], approval(view))


async def test_approval_required_and_reward_dedup(env):
    store, flow, _ = env
    view = await flow.start("u", request())
    draft = view["interrupts"][0]["draft"]
    assert view["status"] == "WAITING"
    assert store.db.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 0
    with pytest.raises(Conflict, match="APPROVAL_REQUIRED"):
        store.complete(
            "u", "e", draft["id"], 1, draft["steps"][0]["id"], datetime.now(UTC).isoformat()
        )
    final = await flow.resume("u", view["thread_id"], approval(view))
    assert final["status"] == "CONFIRMED"
    points = []
    for n, step in enumerate(draft["steps"]):
        timestamp = datetime.now(UTC).isoformat()
        result = store.complete("u", f"e{n}", draft["id"], 1, step["id"], timestamp)
        points.append(result["points_awarded"])
        replay = store.complete("u", f"e{n}", draft["id"], 1, step["id"], timestamp)
        assert replay["replayed"]
        assert replay["points_awarded"] == result["points_awarded"]
        duplicate = store.complete("u", f"duplicate{n}", draft["id"], 1, step["id"], timestamp)
        assert duplicate["points_awarded"] == 0
    assert sum(points) == 100
    assert points == sorted(points)
    assert store.history("u")[0]["completed"] == 1


async def test_topic_selection_is_separate_from_approval(env):
    store, flow, _ = env
    view = await flow.start("u", request(tasks=[]))
    assert view["interrupts"][0]["kind"] == "topic_choice"
    topic = view["interrupts"][0]["topics"][0]
    view = await flow.resume("u", view["thread_id"], {"action": "select", "topic_id": topic["id"]})
    assert view["interrupts"][0]["kind"] == "plan_approval"
    assert store.db.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 0


@pytest.mark.parametrize(
    "field,value,kind",
    [
        ("calendar_known", False, "CALENDAR_UNKNOWN"),
        ("windows", [], "AVAILABILITY_REQUIRED"),
        ("profile", {}, "PROFILE_REQUIRED"),
    ],
)
async def test_missing_conditions_never_become_empty_day(env, field, value, kind):
    _, flow, _ = env
    view = await flow.start("u", request(**{field: value}))
    assert view["interrupts"][0]["kind"] == "conditions"
    assert view["interrupts"][0]["reason"] == kind
    final = await flow.resume("u", view["thread_id"], {"action": "defer"})
    assert final["status"] == "DEFERRED"


async def test_revision_requires_new_approval(env):
    store, flow, _ = env
    view = await flow.start("u", request())
    revised = await flow.resume(
        "u",
        view["thread_id"],
        approval(
            view, "revise", changes={"tasks": [{"id": "t1", "title": "짧게 읽기", "minutes": 5}]}
        ),
    )
    assert revised["interrupts"][0]["draft"]["version"] == 2
    assert store.db.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 0
    with pytest.raises(Conflict, match="STALE_PLAN"):
        await flow.resume("u", revised["thread_id"], approval(view))


async def test_calendar_change_requires_reconfirmation(env):
    store, flow, _ = env
    req = request()
    view = await flow.start("u", req)
    store.add_event("u", "external", req["windows"][0])
    changed = await flow.resume("u", view["thread_id"], approval(view))
    assert changed["interrupts"][0]["reason"] == "CALENDAR_CHANGED"
    assert store.plan("u", approval(view)["draft_id"])["status"] == "DRAFT"


async def test_approval_restores_after_service_restart(env):
    store, flow, cp = env
    req = request()
    first = await flow.start("u", req)
    new = GoalWorkflow(store, cp, DemoRoles(), safety_check=lambda _: False)
    restored = await new.start("u", req)
    assert restored == first
    assert (await new.resume("u", restored["thread_id"], approval(restored)))[
        "status"
    ] == "CONFIRMED"
    assert (await new.start("u", req))["status"] == "CONFIRMED"


async def test_reopen_checkpoint_and_business_files(tmp_path):
    req = request()
    store = SQLiteStore(tmp_path / "app.db")
    async with AsyncSqliteSaver.from_conn_string(str(tmp_path / "checkpoints.db")) as cp:
        flow = GoalWorkflow(store, cp, DemoRoles(), safety_check=lambda _: False)
        waiting = await flow.start("u", req)
    store.close()
    store = SQLiteStore(tmp_path / "app.db")
    async with AsyncSqliteSaver.from_conn_string(str(tmp_path / "checkpoints.db")) as cp:
        flow = GoalWorkflow(store, cp, DemoRoles(), safety_check=lambda _: False)
        assert await flow.start("u", req) == waiting
        assert (await flow.resume("u", waiting["thread_id"], approval(waiting)))[
            "status"
        ] == "CONFIRMED"
    store.close()


async def test_ownership_and_request_identity(env):
    _, flow, _ = env
    req = request()
    waiting = await flow.start("u", req)
    with pytest.raises(Conflict, match="OWNER"):
        await flow.resume("other", waiting["thread_id"], approval(waiting))
    with pytest.raises(Conflict, match="THREAD_INPUT_CONFLICT"):
        await flow.start("u", {**req, "mode": "rush"})


async def test_support_routes_outside_planning(env):
    store, flow, _ = env
    view = await flow.start("u", request(message="SUPPORT_TEST"))
    assert view["status"] == "SUPPORT"
    assert not view["interrupts"]
    assert store.db.execute("SELECT COUNT(*) FROM drafts").fetchone()[0] == 0


async def test_support_during_approval_hides_draft(env):
    store, flow, _ = env
    view = await flow.start("u", request())
    store.enter_support("u")
    held = await flow.resume("u", view["thread_id"], approval(view))
    assert held["status"] == "SUPPORT" and not held["interrupts"]
    assert store.db.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 0


async def test_cancel_never_commits(env):
    store, flow, _ = env
    view = await flow.start("u", request())
    assert (await flow.resume("u", view["thread_id"], approval(view, "cancel")))[
        "status"
    ] == "CANCELLED"
    assert store.db.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 0


async def test_review_and_chat(env):
    store, flow, _ = env
    view = await flow.start("u", request(intent="REVIEW", message="시간이 부족했어요"))
    assert view["interrupts"][0]["kind"] == "review"
    view = await flow.resume("u", view["thread_id"], {"action": "record"})
    assert view["status"] == "REVIEWED"
    assert store.db.execute("SELECT COUNT(*) FROM reviews").fetchone()[0] == 1
    assert (await flow.start("u", request(request_id="chat", intent="CHAT")))["status"] == "REPLIED"


async def test_parallel_preparation_joins_before_planning(env):
    store, _, cp = env

    class BarrierRoles(DemoRoles):
        def __init__(self):
            self.roles = set()
            self.both = asyncio.Event()

        async def generate(self, role, task, data, schema):
            if task in {"goals", "history"}:
                self.roles.add(role)
                if len(self.roles) == 2:
                    self.both.set()
                await asyncio.wait_for(self.both.wait(), 1)
            if task == "plan":
                assert self.both.is_set()
                assert {"director", "analysis"} <= data.keys()
            return await super().generate(role, task, data, schema)

    flow = GoalWorkflow(store, cp, BarrierRoles(), safety_check=lambda _: False)
    assert (await flow.start("u", request()))["status"] == "WAITING"


async def test_out_of_order_completion_rejected(env):
    store, flow, _ = env
    final = await confirmed(flow)
    plan = final["result"]["plan"]
    with pytest.raises(Conflict, match="PREREQUISITE_INCOMPLETE"):
        store.complete(
            "u",
            "e",
            plan["id"],
            plan["version"],
            plan["steps"][1]["id"],
            datetime.now(UTC).isoformat(),
        )


async def test_insufficient_time_and_bounded_revision(env):
    _, flow, _ = env
    req = request(tasks=[{"id": "t", "title": "긴 과업", "minutes": 300}])
    view = await flow.start("u", req)
    assert view["interrupts"][0]["reason"] == "INSUFFICIENT_TIME"
    for _ in range(5):
        if view["status"] != "WAITING":
            break
        view = await flow.resume(
            "u", view["thread_id"], {"action": "update", "changes": {"mode": "rush"}}
        )
    assert view["status"] == "DEFERRED"


async def test_mode_and_calendar_blocking():
    req = GoalRequest.model_validate(
        request(
            tasks=[
                {"id": "important", "title": "중요", "minutes": 15, "importance": 5},
                {
                    "id": "urgent",
                    "title": "긴급",
                    "minutes": 15,
                    "importance": 1,
                    "deadline": (datetime.now(UTC) + timedelta(hours=5)).isoformat(),
                },
            ]
        )
    ).model_dump(mode="json")
    proposal = await DemoRoles().generate(
        "Act-Planner Agent", "plan", {"tasks": req["tasks"]}, Proposal
    )
    assert allocate(req, proposal, [])[0]["task_id"] == "important"
    assert allocate({**req, "mode": "rush"}, proposal, [])[0]["task_id"] == "urgent"


@pytest.mark.parametrize(
    "patch",
    [
        {"goals": [{"id": "x", "title": "x", "period": "daily", "parent_id": "x"}]},
        {
            "tasks": [
                {"id": "a", "title": "a", "minutes": 10, "depends_on": ["b"]},
                {"id": "b", "title": "b", "minutes": 10, "depends_on": ["a"]},
            ]
        },
        {"windows": [{"start": "2026-11-20T10:00:00", "end": "2026-11-20T11:00:00"}]},
    ],
)
def test_invalid_hierarchy_dependency_and_timezone(patch):
    with pytest.raises(ValidationError):
        GoalRequest.model_validate(request(**patch))


async def test_proposal_cannot_change_task_scope():
    req = GoalRequest.model_validate(request()).model_dump(mode="json")
    proposal = await DemoRoles().generate(
        "Act-Planner Agent", "plan", {"tasks": req["tasks"]}, Proposal
    )
    bad = copy.deepcopy(proposal)
    bad.steps[0].minutes = 1
    with pytest.raises(Conflict, match="TASK_DURATION_CHANGED"):
        allocate(req, bad, [])


async def test_calendar_overlap_is_avoided(env):
    store, flow, _ = env
    req = request()
    window = req["windows"][0]
    blocked_end = datetime.fromisoformat(window["start"]) + timedelta(minutes=30)
    store.add_event("u", "meeting", {"start": window["start"], "end": blocked_end.isoformat()})
    waiting = await flow.start("u", req)
    assert waiting["interrupts"][0]["draft"]["steps"][0]["start"] == blocked_end.isoformat()


async def test_random_cosmetic_is_stable_on_replay(env):
    store, flow, _ = env
    final = await confirmed(flow, request(tasks=[{"id": "t", "title": "짧은 일", "minutes": 5}]))
    p = final["result"]["plan"]
    timestamp = datetime.now(UTC).isoformat()
    first = store.complete("u", "event", p["id"], 1, p["steps"][0]["id"], timestamp)
    second = store.complete("u", "event", p["id"], 1, p["steps"][0]["id"], timestamp)
    assert first["cosmetic"] in {"artifact_a", "artifact_b", "artifact_c"}
    assert first["cosmetic"] == second["cosmetic"] == store.history("u")[0]["cosmetic"]
    assert store.history("u")[0]["earned"] == 100


async def test_completed_dependency_is_removed_before_replanning(env):
    store, flow, _ = env
    final = await confirmed(flow, request(tasks=[{"id": "t1", "title": "선행", "minutes": 5}]))
    p = final["result"]["plan"]
    store.complete("u", "done", p["id"], 1, p["steps"][0]["id"], datetime.now(UTC).isoformat())
    waiting = await flow.start(
        "u",
        request(
            request_id="next",
            tasks=[
                {"id": "t1", "title": "선행", "minutes": 5},
                {"id": "t2", "title": "후행", "minutes": 5, "depends_on": ["t1"]},
            ],
        ),
    )
    assert waiting["interrupts"][0]["kind"] == "plan_approval"
    assert [t["id"] for t in waiting["interrupts"][0]["draft"]["tasks"]] == ["t2"]


async def test_approval_of_competing_plan_detects_revision(env):
    _, flow, _ = env
    req = request()
    one = await flow.start("u", req)
    two = await flow.start("u", {**req, "request_id": "other"})
    assert (await flow.resume("u", one["thread_id"], approval(one)))["status"] == "CONFIRMED"
    result = await flow.resume("u", two["thread_id"], approval(two))
    assert result["interrupts"][0]["reason"] == "CALENDAR_CHANGED"


async def test_no_transaction_during_model_call_or_approval(env):
    store, _, cp = env

    class CheckingRoles(DemoRoles):
        async def generate(self, *args):
            assert not store.db.in_transaction
            return await super().generate(*args)

    flow = GoalWorkflow(store, cp, CheckingRoles(), safety_check=lambda _: False)
    waiting = await flow.start("u", request())
    assert waiting["status"] == "WAITING"
    assert not store.db.in_transaction


async def test_repeated_event_id_cannot_target_different_step(env):
    store, flow, _ = env
    final = await confirmed(flow)
    p = final["result"]["plan"]
    timestamp = datetime.now(UTC).isoformat()
    store.complete("u", "same", p["id"], 1, p["steps"][0]["id"], timestamp)
    with pytest.raises(Conflict, match="EVENT_ID_CONFLICT"):
        store.complete("u", "same", p["id"], 1, p["steps"][1]["id"], timestamp)
