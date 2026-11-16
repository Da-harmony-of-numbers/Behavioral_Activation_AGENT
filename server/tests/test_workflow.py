import asyncio
from uuid import uuid4

import httpx
import pytest

from app.agent.llm import DemoProvider
from app.agent.safety import safety_reason
from app.config import Settings
from app.main import create_app


def rid():
    return str(uuid4())


PROFILE = {
    "values": ["health"],
    "goal": "잠깐 몸을 움직이고 싶어요",
    "available_minutes": 10,
    "place": "집",
    "energy": 2,
}


@pytest.fixture
async def harness(tmp_path):
    app = create_app(Settings(data_dir=tmp_path))
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c,
    ):
        cred = (await c.post("/api/sessions")).json()
        c.headers["Authorization"] = "Bearer " + cred["access_token"]
        yield app, c, cred


async def post(c, path, body):
    r = await c.post("/api/" + path, json=body)
    assert r.status_code == 200, r.text
    return r.json()


async def draft(c):
    return (await post(c, "intake", {"request_id": rid(), "profile": PROFILE}))["plan"]


def ref(p):
    return {k: p[k] for k in ("plan_id", "plan_version")}


async def approve(c, p):
    return await post(c, "decisions", {"request_id": rid(), **ref(p), "decision": "approve"})


@pytest.mark.asyncio
async def test_durable_revision_approval_completion(harness):
    app, c, _ = harness
    p = await draft(c)
    service = app.state.service
    row = service.db.one("SELECT thread_id FROM plans WHERE plan_id=?", (p["plan_id"],))
    snap = await service.graph.aget_state(service.config(row["thread_id"]))
    assert snap.tasks[0].interrupts and p["status"] == "DRAFT"
    revised = await post(c, "decisions", {"request_id": rid(), **ref(p), "decision": "revise"})
    assert revised["plan"]["duration_minutes"] == 2
    assert revised["plan"]["plan_id"] == p["plan_id"]
    stale = await c.post(
        "/api/decisions", json={"request_id": rid(), **ref(p), "decision": "approve"}
    )
    assert stale.status_code == 409
    p = revised["plan"]
    body = {"request_id": rid(), **ref(p), "decision": "approve"}
    first = await post(c, "decisions", body)
    second = await post(c, "decisions", body)
    assert first["plan"] == second["plan"] and first["plan"]["status"] == "CONFIRMED"
    assert second["operation"]["replayed"]
    event = {"event_id": rid(), "kind": "complete", "source": "simulator", **ref(p)}
    done = await post(c, "events", event)
    duplicate = await post(c, "events", {**event, "event_id": rid()})
    assert duplicate["growth"] == done["growth"] == 1 and len(duplicate["history"]) == 1
    assert len(service.effects(duplicate["session_id"])["effects"]) >= 1


@pytest.mark.asyncio
async def test_restart_resume(tmp_path):
    app = create_app(Settings(data_dir=tmp_path))
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c,
    ):
        cred = (await c.post("/api/sessions")).json()
        c.headers["Authorization"] = "Bearer " + cred["access_token"]
        p = await draft(c)
    app2 = create_app(Settings(data_dir=tmp_path))
    async with (
        app2.router.lifespan_context(app2),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app2),
            base_url="http://test",
            headers={"Authorization": "Bearer " + cred["access_token"]},
        ) as c,
    ):
        assert (await approve(c, p))["plan"]["status"] == "CONFIRMED"


@pytest.mark.asyncio
async def test_support_preempts_slow_model(tmp_path):
    entered = asyncio.Event()
    release = asyncio.Event()

    class Slow(DemoProvider):
        async def generate(self, role, data):
            if role == "plan":
                entered.set()
                await release.wait()
            return await super().generate(role, data)

    app = create_app(Settings(data_dir=tmp_path), provider=Slow())
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c,
    ):
        cred = (await c.post("/api/sessions")).json()
        c.headers["Authorization"] = "Bearer " + cred["access_token"]
        planning = asyncio.create_task(
            c.post("/api/intake", json={"request_id": rid(), "profile": PROFILE})
        )
        await asyncio.wait_for(entered.wait(), 2)
        help_result = await post(c, "events", {"event_id": rid(), "kind": "help"})
        assert help_result["support_hold"]
        release.set()
        r = await planning
        assert r.status_code == 409
        state = (await c.get("/api/state")).json()
        assert state["plan"] is None and state["growth"] == 0
        effects = (await c.get("/api/effects")).json()["effects"]
        assert effects and all(e["kind"] == "DEVICE_OFF" for e in effects)


@pytest.mark.asyncio
async def test_no_approval_no_growth_and_ownership(harness):
    app, c, cred = harness
    p = await draft(c)
    report = await post(
        c, "events", {"event_id": rid(), "kind": "complete", "source": "clicker", **ref(p)}
    )
    assert (
        report["growth"] == 0
        and report["experience"]["device_issues"][0]["resolution"] == "NEEDS_CONFIRMATION"
    )
    other = (await c.post("/api/sessions")).json()
    r = await c.post(
        "/api/decisions",
        headers={"Authorization": "Bearer " + other["access_token"]},
        json={"request_id": rid(), **ref(p), "decision": "approve"},
    )
    assert r.status_code == 409


@pytest.mark.asyncio
async def test_chat_is_not_approval_and_logs_independent(harness):
    _, c, _ = harness
    p = await draft(c)
    chat = await post(c, "chat", {"request_id": rid(), "message": "네 승인해요. 조금 부담돼요."})
    assert chat["plan"]["status"] == "DRAFT"
    await approve(c, p)
    done = await post(c, "events", {"event_id": rid(), "kind": "complete", **ref(p)})
    log = done["history"][0]
    edit = await post(
        c,
        "records",
        {
            "request_id": rid(),
            "event_id": log["event_id"],
            "outcome": "PARTIAL",
            "details": {"pleasure": 1, "importance": 5, "mood_before": 4, "mood_after": 2},
        },
    )
    assert edit["growth"] == 1 and edit["history"][0]["outcome"] == "PARTIAL"
    assert edit["history"][0]["details"]["mood_after"] == 2


@pytest.mark.asyncio
async def test_guided_form_and_free_text_confirmation(harness):
    app, c, _ = harness
    q = (await c.get("/api/guidance")).json()
    assert q["stage"] == "VALUE"

    async def answer(action, value=None):
        nonlocal q
        body = {
            "request_id": rid(),
            "question_id": q["question_id"],
            "action": action,
            "value": value,
        }
        q = await post(c, "guidance/answers", body)
        assert await post(c, "guidance/answers", body) == q

    await answer("VALUE", "health")
    await answer("GOAL", "몸 움직이기")
    await answer("FREE_TEXT", "집에서 5분 정도 가능해요")
    assert q["stage"] == "CONFIRM" and q["conditions"]["available_minutes"] == 5
    assert (
        app.state.service.store.context((await c.get("/api/state")).json()["session_id"])["profile"]
        is None
    )
    await answer("CONFIRM")
    assert q["stage"] == "READY"
    await answer("PROPOSE")
    assert q["stage"] == "ACTIVITY"
    state = (await c.get("/api/state")).json()
    assert state["plan"]["status"] == "DRAFT" and state["profile"]["available_minutes"] == 5


@pytest.mark.asyncio
async def test_request_id_reuse_and_model_failure(harness):
    app, c, _ = harness
    p = await draft(c)
    body = {"request_id": rid(), "message": "안녕"}
    await post(c, "chat", body)
    assert (await c.post("/api/chat", json={**body, "message": "다른 입력"})).status_code == 409

    class Broken(DemoProvider):
        async def generate(self, role, data):
            raise ValueError("broken")

    app.state.service.provider = Broken()
    r = await c.post("/api/chat", json={"request_id": rid(), "message": "안녕"})
    assert r.status_code == 503
    assert (await c.get("/api/state")).json()["plan"] == p


@pytest.mark.asyncio
async def test_rest_and_new_plan_require_approval(harness):
    _, c, _ = harness
    p = await draft(c)
    await approve(c, p)
    rest = await post(c, "adjustments", {"request_id": rid(), **ref(p), "choice": "REST"})
    assert rest["experience"]["resting"] and rest["growth"] == 0
    returned = await post(c, "visits", {"request_id": rid(), "choice": "return"})
    assert returned["plan"]["status"] == "DRAFT" and returned["plan"]["plan_id"] != p["plan_id"]


@pytest.mark.asyncio
async def test_schedule_and_assessment_guard(harness):
    _, c, _ = harness
    p = await draft(c)
    r = await c.post("/api/assessments", json={"request_id": rid(), "answers": [0] * 8 + [4]})
    assert r.status_code == 422
    support = await post(c, "assessments", {"request_id": rid(), "answers": [0] * 8 + [1]})
    assert support["support_hold"] and support["experience"]["assessments"][0]["item9"] == 1
    assert (await approve(c, p))["plan"]["status"] == "DRAFT"


@pytest.mark.parametrize(
    "text,hold",
    [
        ("오늘은 죽고 싶어요", True),
        ("자해할 생각은 없어요", False),
        ("자해할 생각은 없지만 죽을 계획이 있어요", True),
        ('"죽고 싶다"라는 표현의 뜻이 궁금해요', False),
        ("한 문장만 읽어보고 싶어요", False),
    ],
)
def test_context_rules(text, hold):
    assert bool(safety_reason({"message": text})) == hold


@pytest.mark.asyncio
async def test_graph_topology(harness):
    app, _, _ = harness
    graph = app.state.service.graph.get_graph()
    assert len(graph.nodes) == 10  # START / END plus eight named nodes
    assert len(graph.edges) == 18


@pytest.mark.asyncio
async def test_invalid_conditions_and_bounds(harness):
    _, c, _ = harness
    q = (await c.get("/api/guidance")).json()
    r = await c.post(
        "/api/guidance/answers",
        json={
            "request_id": rid(),
            "question_id": q["question_id"],
            "action": "VALUE",
            "value": "invalid",
        },
    )
    assert r.status_code == 422
    assert (
        await c.post("/api/checkins", json={"request_id": rid(), "mood": -1})
    ).status_code == 422
    assert (
        await c.post("/api/intake", json={"request_id": rid(), "profile": {**PROFILE, "energy": 9}})
    ).status_code == 422
    p = await draft(c)
    assert (
        await c.post(
            "/api/decisions",
            json={"request_id": rid(), **ref(p), "decision": "revise", "alternative_index": -1},
        )
    ).status_code == 422


@pytest.mark.asyncio
async def test_request_journal_recovery_after_business_commit(harness):
    app, c, cred = harness
    p = await draft(c)
    body = {"request_id": rid(), **ref(p), "decision": "revise"}
    result = await post(c, "decisions", body)
    with app.state.service.db.tx() as db:
        db.execute(
            "UPDATE request_journal SET response_json=NULL,status='RUNNING' WHERE request_id=?",
            (body["request_id"],),
        )
    again = await post(c, "decisions", body)
    assert again["plan"]["plan_version"] == result["plan"]["plan_version"] == 2
    await approve(c, again["plan"])


@pytest.mark.asyncio
async def test_checkpoint_recovery_without_draft_checkpoint(harness):
    app, c, _ = harness
    p = await draft(c)
    row = app.state.service.db.one("SELECT thread_id FROM plans WHERE plan_id=?", (p["plan_id"],))
    await app.state.service.saver.adelete_thread(row["thread_id"])
    assert (await approve(c, p))["plan"]["status"] == "CONFIRMED"


@pytest.mark.asyncio
async def test_explicit_adjustment_keeps_active_plan_until_approval(harness):
    _, c, _ = harness
    p = await draft(c)
    await approve(c, p)
    changed = await post(c, "adjustments", {"request_id": rid(), **ref(p), "choice": "SCALE_DOWN"})
    assert changed["active_plan"]["plan_id"] == p["plan_id"]
    new = changed["plan"]
    assert new["plan_id"] != p["plan_id"] and new["status"] == "DRAFT"
    approved = await approve(c, new)
    assert approved["active_plan"]["plan_id"] == new["plan_id"]
    stale = await post(
        c, "events", {"event_id": rid(), "kind": "complete", "source": "clicker", **ref(p)}
    )
    assert stale["growth"] == 0


@pytest.mark.asyncio
async def test_notifications_ack_and_session_delete(harness):
    app, c, cred = harness
    settings = (await c.get("/api/state")).json()["experience"]["settings"]
    settings.update(notification_enabled=True, quiet_start="00:00", quiet_end="00:00")
    await post(c, "preferences", {"request_id": rid(), "settings": settings})
    p = await draft(c)
    state = await approve(c, p)
    assert len(state["experience"]["notifications"]) == 1
    effects = (await c.get("/api/effects")).json()["effects"]
    effect = next(e for e in effects if e["kind"] == "SCHEDULE_NOTIFICATION")
    assert (await c.post("/api/effects/" + effect["effect_id"] + "/ack")).status_code == 200
    assert effect["effect_id"] not in [
        e["effect_id"] for e in (await c.get("/api/effects")).json()["effects"]
    ]
    assert (await c.delete("/api/session")).status_code == 204
    assert (await c.get("/api/state")).status_code == 401


@pytest.mark.asyncio
async def test_cancel_and_no_response_do_not_change_growth(harness):
    _, c, _ = harness
    p = await draft(c)
    await post(c, "decisions", {"request_id": rid(), **ref(p), "decision": "cancel"})
    state = (await c.get("/api/state")).json()
    assert state["history"] == [] and state["growth"] == 0
    state = await post(c, "visits", {"request_id": rid(), "choice": "return"})
    p = state["plan"]
    await approve(c, p)
    state = (await c.get("/api/state")).json()
    assert state["plan"]["status"] == "CONFIRMED" and state["history"] == []


@pytest.mark.asyncio
async def test_guidance_proposal_recovers_after_model_error(harness):
    app, c, _ = harness
    q = (await c.get("/api/guidance")).json()
    for action, value in [("VALUE", "health"), ("GOAL", "움직이기"), ("TIME", 5), ("PLACE", "집")]:
        q = await post(
            c,
            "guidance/answers",
            {
                "request_id": rid(),
                "question_id": q["question_id"],
                "action": action,
                "value": value,
            },
        )

    class Broken(DemoProvider):
        async def generate(self, role, data):
            raise ValueError("unavailable")

    app.state.service.provider = Broken()
    body = {"request_id": rid(), "question_id": q["question_id"], "action": "PROPOSE"}
    assert (await c.post("/api/guidance/answers", json=body)).status_code == 503
    app.state.service.provider = DemoProvider()
    assert (await post(c, "guidance/answers", body))["stage"] == "ACTIVITY"


@pytest.mark.asyncio
async def test_parallel_independent_chat_and_plan(harness):
    app, c, _ = harness
    p = await draft(c)
    entered = asyncio.Event()
    release = asyncio.Event()

    class Slow(DemoProvider):
        async def generate(self, role, data):
            if role == "chat":
                entered.set()
                await release.wait()
            return await super().generate(role, data)

    app.state.service.provider = Slow()
    pending = asyncio.create_task(
        c.post("/api/chat", json={"request_id": rid(), "message": "오늘 안녕"})
    )
    await asyncio.wait_for(entered.wait(), 2)
    approved = await asyncio.wait_for(approve(c, p), 2)
    assert approved["plan"]["status"] == "CONFIRMED"
    release.set()
    # The late conversational result used an earlier plan snapshot and must be retried.
    assert (await pending).status_code == 409


@pytest.mark.asyncio
async def test_support_has_priority_over_cached_response(harness):
    _, c, _ = harness
    p = await draft(c)
    body = {"request_id": rid(), **ref(p), "decision": "approve"}
    await post(c, "decisions", body)
    await post(c, "events", {"event_id": rid(), "kind": "help"})
    assert (await post(c, "decisions", body))["support_hold"]


@pytest.mark.asyncio
async def test_changed_conditions_create_draft_and_require_new_approval(harness):
    _, c, _ = harness
    p = await draft(c)
    await approve(c, p)
    q = (await c.get("/api/guidance")).json()
    q = await post(
        c,
        "guidance/answers",
        {
            "request_id": rid(),
            "question_id": q["question_id"],
            "action": "FREE_TEXT",
            "value": "집에서 1분만 가능해요",
        },
    )
    assert (await c.get("/api/state")).json()["profile"]["available_minutes"] == 10
    q = await post(
        c,
        "guidance/answers",
        {"request_id": rid(), "question_id": q["question_id"], "action": "CONFIRM"},
    )
    await post(
        c,
        "guidance/answers",
        {"request_id": rid(), "question_id": q["question_id"], "action": "PROPOSE"},
    )
    state = (await c.get("/api/state")).json()
    assert state["active_plan"]["plan_id"] == p["plan_id"]
    assert state["plan"]["status"] == "DRAFT" and state["plan"]["duration_minutes"] == 1
    assert state["plan"]["plan_id"] != p["plan_id"]
    assert state["plan"]["title"] != p["title"]


async def test_daily_checkin_preserves_plan_and_uses_latest_energy(harness):
    app, c, cred = harness
    p = await draft(c)
    revised = await post(
        c, "checkins", {"request_id": rid(), "energy": 1, "suggest_activity": True}
    )
    assert revised["plan"]["plan_id"] == p["plan_id"]
    assert revised["plan"]["plan_version"] == p["plan_version"]
    assert app.state.service.store.context(cred["session_id"])["today_conditions"]["energy"] == 1
    await approve(c, p)
    await post(c, "events", {"event_id": rid(), "kind": "complete", **ref(p)})
    kept = await post(c, "daily", {"request_id": rid(), "action": "show"})
    assert kept["plan"]["status"] == "COMPLETED"
    new = await post(c, "daily", {"request_id": rid(), "action": "next"})
    assert new["plan"]["status"] == "DRAFT" and new["plan"]["plan_id"] != p["plan_id"]
    rows = app.state.service.db.rows(
        "SELECT output_json FROM model_outputs WHERE session_id=?", (cred["session_id"],)
    )
    assert rows


async def test_day_difficulty_without_plan_and_target_validation(harness):
    _, c, _ = harness
    rest = await post(c, "adjustments", {"request_id": rid(), "scope": "day", "choice": "REST"})
    assert rest["experience"]["resting"] and rest["plan"] is None
    small = await post(
        c, "adjustments", {"request_id": rid(), "scope": "day", "choice": "SCALE_DOWN"}
    )
    assert small["plan"] is None and "중요한" in small["message"]
    p = await draft(c)
    conflict = await c.post(
        "/api/adjustments", json={"request_id": rid(), "scope": "day", "choice": "CHANGE"}
    )
    assert conflict.status_code == 409
    missing = await c.post("/api/adjustments", json={"request_id": rid(), "choice": "CHANGE"})
    assert missing.status_code == 422
    assert p["status"] == "DRAFT"


async def test_replayed_approval_returns_current_revision(harness):
    _, c, _ = harness
    p = await draft(c)
    body = {"request_id": rid(), **ref(p), "decision": "approve"}
    approved = await post(c, "decisions", body)
    done = await post(c, "events", {"event_id": rid(), "kind": "complete", **ref(p)})
    replay = await post(c, "decisions", body)
    assert replay["plan"]["status"] == "COMPLETED"
    assert replay["state_revision"] == done["state_revision"] > approved["state_revision"]
    assert replay["operation"]["replayed"] and replay["growth"] == 1


@pytest.mark.parametrize("source", ["app", "clicker", "simulator"])
async def test_late_completion_uses_approval_interval(harness, source):
    from datetime import UTC, datetime

    _, c, _ = harness
    p = await draft(c)
    await approve(c, p)
    occurred = datetime.now(UTC).isoformat()
    q = (await post(c, "adjustments", {"request_id": rid(), **ref(p), "choice": "CHANGE"}))["plan"]
    await approve(c, q)
    body = {
        "event_id": rid(),
        "kind": "complete",
        "source": source,
        "occurred_at": occurred,
        **ref(p),
    }
    done = await post(c, "events", body)
    assert done["operation"]["status"] == "APPLIED"
    assert done["active_plan"]["plan_id"] == q["plan_id"]
    assert datetime.fromisoformat(done["history"][0]["created_at"]) == datetime.fromisoformat(
        occurred
    )
    assert datetime.fromisoformat(done["history"][0]["received_at"]) >= datetime.fromisoformat(
        occurred
    )
    duplicate = await post(c, "events", {**body, "event_id": rid()})
    assert duplicate["operation"]["status"] == "DUPLICATE" and duplicate["growth"] == 1


async def test_unapproved_or_held_events_are_retained(harness):
    app, c, cred = harness
    p = await draft(c)
    for source in ["app", "clicker"]:
        r = await post(
            c, "events", {"event_id": rid(), "kind": "complete", "source": source, **ref(p)}
        )
        assert r["operation"]["status"] == "NEEDS_CONFIRMATION" and not r["history"]
    await post(c, "events", {"event_id": rid(), "kind": "help"})
    body = {"event_id": rid(), "kind": "complete", **ref(p)}
    held = await post(c, "events", body)
    assert held["operation"]["status"] == "HELD"
    assert (
        app.state.service.db.one(
            "SELECT resolution FROM device_events WHERE id=?", (body["event_id"],)
        )["resolution"]
        == "HELD"
    )
    assert (await post(c, "events", body))["operation"]["replayed"]


async def test_effect_result_retry_expiry_and_target_isolation(harness):
    app, c, _ = harness
    p = await draft(c)
    await approve(c, p)
    await post(c, "events", {"event_id": rid(), "kind": "complete", **ref(p)})
    effects = (await c.get("/api/effects")).json()["effects"]
    items = {e["target"]: e for e in effects if e["kind"] == "COMPLETION_FEEDBACK"}
    assert set(items) == {"app", "clicker"}
    success = await c.post(
        "/api/effects/" + items["app"]["effect_id"] + "/ack",
        json={"request_id": rid(), "status": "SUCCEEDED"},
    )
    assert success.json()["status"] == "ACKNOWLEDGED"
    body = {"request_id": rid(), "status": "FAILED", "retryable": True, "reason": "disconnected"}
    url = "/api/effects/" + items["clicker"]["effect_id"] + "/ack"
    failure = await c.post(url, json=body)
    assert failure.json()["status"] == "PENDING"
    assert (await c.post(url, json=body)).json() == failure.json()
    assert (await c.post(url, json={**body, "status": "SUCCEEDED"})).status_code == 409
    pending = (await c.get("/api/effects")).json()["effects"]
    assert items["clicker"]["effect_id"] in [e["effect_id"] for e in pending]
    assert items["app"]["effect_id"] not in [e["effect_id"] for e in pending]
    with app.state.service.db.tx() as db:
        db.execute(
            "UPDATE effects SET expires_at='2000-01-01T00:00:00+00:00' WHERE effect_id=?",
            (items["clicker"]["effect_id"],),
        )
    assert items["clicker"]["effect_id"] not in [
        e["effect_id"] for e in (await c.get("/api/effects")).json()["effects"]
    ]
    late = await c.post(url, json={"request_id": rid(), "status": "SUCCEEDED"})
    assert late.json()["status"] == "EXPIRED"


async def test_support_cancels_already_scheduled_os_notification(harness):
    from datetime import UTC, datetime, timedelta

    _, c, _ = harness
    current = (await c.get("/api/state")).json()
    settings = {
        **current["experience"]["settings"],
        "notification_enabled": True,
        "quiet_start": "00:00",
        "quiet_end": "00:00",
    }
    await post(c, "preferences", {"request_id": rid(), "settings": settings})
    p = await draft(c)
    await approve(c, p)
    await post(
        c,
        "schedules",
        {
            "request_id": rid(),
            **ref(p),
            "scheduled_at": (datetime.now(UTC) + timedelta(hours=1)).isoformat(),
        },
    )
    schedules = [
        e
        for e in (await c.get("/api/effects")).json()["effects"]
        if e["kind"] == "SCHEDULE_NOTIFICATION"
    ]
    for effect in schedules:
        await c.post("/api/effects/" + effect["effect_id"] + "/ack")
    await post(c, "events", {"event_id": rid(), "kind": "help"})
    effects = (await c.get("/api/effects")).json()["effects"]
    assert {e["kind"] for e in effects} == {"DEVICE_OFF", "CANCEL_NOTIFICATIONS"}
    cancelled = next(e for e in effects if e["kind"] == "CANCEL_NOTIFICATIONS")["payload"][
        "notification_ids"
    ]
    assert all(e["payload"]["notification_id"] in cancelled for e in schedules)


async def test_model_receives_today_energy_without_overwriting_profile(tmp_path):
    class Capture(DemoProvider):
        energy = None

        async def generate(self, role, data):
            if role == "plan":
                self.energy = data["profile"]["energy"]
            return await super().generate(role, data)

    provider = Capture()
    app = create_app(Settings(data_dir=tmp_path), provider=provider)
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c,
    ):
        cred = (await c.post("/api/sessions")).json()
        c.headers["Authorization"] = "Bearer " + cred["access_token"]
        await post(c, "checkins", {"request_id": rid(), "energy": 1})
        view = await post(c, "intake", {"request_id": rid(), "profile": PROFILE})
        assert provider.energy == 1 and view["profile"]["energy"] == PROFILE["energy"]


async def test_repeated_help_preserves_priority_effects(harness):
    _, c, _ = harness
    for _ in range(3):
        await post(c, "events", {"event_id": rid(), "kind": "help"})
    effects = (await c.get("/api/effects")).json()["effects"]
    assert len(effects) == 1 and effects[0]["kind"] == "DEVICE_OFF"


def test_upgrade_preserves_version_three_data(tmp_path):
    import sqlite3
    from pathlib import Path

    from app.db import Database

    db = sqlite3.connect(tmp_path / "app.db")
    for file in sorted((Path(__file__).parents[1] / "migrations").glob("00[1-3]*.sql")):
        db.executescript(file.read_text())
    db.execute(
        "INSERT INTO sessions(session_id,token_hash,message,created_at) VALUES ('old','hash','kept','2026-01-01T00:00:00+00:00')"
    )
    db.commit()
    db.close()
    upgraded = Database(tmp_path)
    assert upgraded.one("PRAGMA user_version")["user_version"] == 4
    assert upgraded.one("SELECT message,state_revision FROM sessions WHERE session_id='old'") == {
        "message": "kept",
        "state_revision": 0,
    }


async def test_lost_support_response_replays_applied_receipt(harness):
    _, c, _ = harness
    body = {"event_id": rid(), "kind": "help"}
    first = await post(c, "events", body)
    replay = await post(c, "events", body)
    assert first["operation"]["status"] == replay["operation"]["status"] == "APPLIED"
    assert replay["support_hold"] and replay["operation"]["replayed"]


async def test_support_request_bypasses_graph_and_model(harness):
    app, c, _ = harness

    async def forbidden(*args, **kwargs):
        raise AssertionError("Support must not start a graph or model")

    app.state.service.run_graph = forbidden
    app.state.service.provider.generate = forbidden
    result = await post(c, "events", {"event_id": rid(), "kind": "help"})
    assert result["support_hold"] and result["trace"] == []
    assert {e["kind"] for e in (await c.get("/api/effects")).json()["effects"]} == {"DEVICE_OFF"}


async def test_graph_guard_calls_shared_support_then_ends(harness):
    from app.agent.state import RunContext

    app, _, cred = harness
    svc = app.state.service
    sid = cred["session_id"]
    ctx = RunContext(svc, sid, rid(), {"kind": "help"}, "CHAT", "guard-test", rid())
    result = await svc.graph.ainvoke(
        {"context": svc.store.context(sid)}, svc.config("guard-test"), context=ctx
    )
    assert result["safety"]["action"] == "HOLD"
    assert svc.store.session(sid)["support_hold"]
    graph = svc.graph.get_graph()
    assert "CrisisEscalationNode" not in graph.nodes
    assert [t["node"] for t in svc.store.view(sid)["trace"]] == ["SafetyGuardNode"]


async def test_clicker_completion_and_pet_are_code_paths(harness):
    app, c, _ = harness
    p = await draft(c)
    await approve(c, p)
    before = len((await c.get("/api/state")).json()["trace"])

    async def forbidden(*args, **kwargs):
        raise AssertionError("Clicker events do not require LLM or graph execution")

    app.state.service.provider.generate = forbidden
    app.state.service.run_graph = forbidden
    done = await post(
        c, "events", {"event_id": rid(), "kind": "complete", "source": "clicker", **ref(p)}
    )
    pet = await post(c, "events", {"event_id": rid(), "kind": "pet", "source": "clicker"})
    assert len(pet["trace"]) == before and pet["growth"] == done["growth"] == 1
    assert len(pet["history"]) == 1
    effects = (await c.get("/api/effects")).json()["effects"]
    assert {"PET_REACTION", "COMPLETION_FEEDBACK"} <= {e["kind"] for e in effects}
