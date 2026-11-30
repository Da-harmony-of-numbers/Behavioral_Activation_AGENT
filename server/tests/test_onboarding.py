"""Onboarding follows the steps in docs/architecture/profile-values-preferences-ux.md."""

import sqlite3
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from uuid import uuid4

import httpx
import pytest

from app.core.config import Settings
from app.domains.workflow.engine.agents import preferred_action
from app.main import create_app

GRATITUDE = "고마운 마음을 표현하고 싶어요."
TODAY = datetime.now(UTC).date().isoformat()


def uid():
    return str(uuid4())


@asynccontextmanager
async def opened(tmp_path, token=None):
    app = create_app(Settings(data_dir=tmp_path))
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        token = token or (await client.post("/api/sessions")).json()["access_token"]
        client.headers["Authorization"] = "Bearer " + token
        yield app, client


@pytest.fixture
async def api(tmp_path):
    async with opened(tmp_path) as running:
        yield running


async def send(client, path, body, status=200):
    response = await client.post("/api/" + path, json={"request_id": uid(), **body})
    assert response.status_code == status, response.text
    return response.json()


async def save(client, step, **body):
    return await send(client, "onboarding", {"step": step, **body})


async def save_value(client, **changes):
    body = {"area": "RELATIONSHIPS", "value": GRATITUDE, **changes}
    return await save(client, "profile", **body)


def step(state):
    return state["goal_workspace"]["onboarding_step"]


def profile(state):
    return state["experience"]["settings"].get("value_profile")


def waiting(state):
    return state["goal_workspace"]["run"]["interrupts"][0]


async def check(client):
    body = {"intent": "HABIT_CHECK", "profile": {"values": [GRATITUDE]}, "local_day": TODAY}
    return await send(client, "goals/start", {**body, "calendar_known": False})


async def answer(client, state, action, **changes):
    body = {
        "thread_id": state["goal_workspace"]["run"]["thread_id"],
        "interrupt_id": waiting(state)["interrupt_id"],
        "decision": {"action": action, **changes},
    }
    return await send(client, "goals/resume", body)


async def get_ready(client):
    screening = await check(client)
    assert waiting(screening)["reason"] == "SCREENING_REQUIRED"
    await send(client, "assessments", {"answers": [0] * 9})
    safety = await answer(client, screening, "update")
    assert waiting(safety)["reason"] == "CURRENT_SAFETY"
    return await answer(client, safety, "continue_safe")


async def propose(client, preferences, **entry):
    habit = {"area": "RELATIONSHIPS", "value": GRATITUDE, "mode": "suggest", **entry}
    body = {
        "intent": "HABIT_SETUP",
        "local_day": TODAY,
        "calendar_known": False,
        "profile": {"values": [GRATITUDE], "preferences": preferences, "routines": ["일어난 뒤"]},
        "habit_entry": habit,
    }
    return await send(client, "goals/start", body)


async def approve_first_plan(client):
    proposal = await propose(client, [])
    plan = await answer(client, proposal, "select")
    draft = waiting(plan)["draft"]
    return await answer(client, plan, "approve", draft_id=draft["id"], version=draft["version"])


async def test_each_saved_step_is_restored_after_a_restart(tmp_path):
    async with opened(tmp_path) as (_, client):
        assert step((await client.get("/api/state")).json()) == "basics"
        skipped = await save(client, "basics")
        assert step(skipped) == "area"
        assert skipped["experience"]["settings"]["onboarding_draft"]["display_name"] == ""
        await save(client, "basics", display_name=" 민 ", routine="일어난 뒤")
        token = client.headers["Authorization"].removeprefix("Bearer ")

    async with opened(tmp_path, token) as (_, client):
        assert step((await client.get("/api/state")).json()) == "area"
        paused = await save(client, "area", area="EDUCATION_CAREER")
        assert step(paused) == "value"
        assert "onboarding_draft" not in paused["experience"]["settings"]
        assert profile(paused)["display_name"] == "민"
        assert profile(paused)["routine"] == "일어난 뒤"
        assert profile(paused)["status"] == "AREA_ONLY"

    async with opened(tmp_path, token) as (_, client):
        assert step((await client.get("/api/state")).json()) == "value"
        edited = "고마운 마음을 자주 표현하고 싶어요."
        saved = await save_value(client, value=edited)
        assert step(saved) == "readiness"
        assert (profile(saved)["value"], profile(saved)["preference"]) == (edited, "")
        assert saved["experience"]["settings"]["onboarding_complete"] is False


async def test_changing_the_area_drops_what_was_chosen_for_the_old_one(api):
    _, client = api
    await save(client, "area", area="RECREATION")
    settings = (await client.get("/api/state")).json()["experience"]["settings"]
    settings["value_profile"]["preference"] = "집에서 혼자 즐기기"
    await send(client, "preferences", {"settings": settings})

    same = await save(client, "area", area="RECREATION")
    assert profile(same)["preference"] == "집에서 혼자 즐기기"
    changed = await save(client, "area", area="RELATIONSHIPS")
    assert profile(changed)["preference"] == ""

    await save_value(client, preference="짧은 글로 전하기", action_candidate="엄마에게 문자하기")
    refused = await client.post(
        "/api/onboarding", json={"request_id": uid(), "step": "area", "area": "RECREATION"}
    )
    assert refused.json()["error"]["code"] == "PROFILE_CONFIRMED"
    kept = profile((await client.get("/api/state")).json())
    assert (kept["value"], kept["preference"]) == (GRATITUDE, "짧은 글로 전하기")
    replaced = profile(await save_value(client, area="RECREATION", value="마음 편히 쉬고 싶어요."))
    assert replaced["preference"] == ""
    assert "action_candidate" not in replaced


async def test_a_repeated_save_is_applied_once(api):
    _, client = api
    body = {"request_id": uid(), "step": "basics", "display_name": "민"}
    first = (await client.post("/api/onboarding", json=body)).json()
    await save(client, "area", area="RECREATION")
    again = (await client.post("/api/onboarding", json=body)).json()
    assert again["operation"]["replayed"] is True
    assert again["state_revision"] > first["state_revision"]
    assert step(again) == "value" and profile(again)["display_name"] == "민"
    reused = await client.post("/api/onboarding", json={**body, "display_name": "다른 이름"})
    assert reused.json()["error"]["code"] == "REQUEST_ID_REUSED"


async def test_readiness_can_wait_and_approval_finishes_onboarding(api):
    _, client = api
    await save_value(client)
    postponed = await answer(client, await check(client), "defer")
    assert step(postponed) == "readiness" and profile(postponed)["value"] == GRATITUDE

    ready = await get_ready(client)
    assert step(ready) == "first_plan"
    assert ready["goal_workspace"]["run"]["status"] == "READY"
    proposal = await propose(client, [])
    assert waiting(proposal)["proposal"]["cue"] == "일어난 뒤"
    plan = await answer(client, proposal, "select")
    draft = waiting(plan)["draft"]
    restored = (await client.get("/api/state")).json()
    assert step(restored) == "first_plan" and waiting(restored)["draft"]["id"] == draft["id"]

    done = await answer(client, plan, "approve", draft_id=draft["id"], version=draft["version"])
    assert step(done) == "done"


async def test_the_same_value_gets_a_different_action_for_each_preference(api):
    _, client = api
    await save_value(client)
    await get_ready(client)
    actions = [
        waiting(await propose(client, preferences))["proposal"]["action"]
        for preferences in (["짧은 글로 전하기"], ["만났을 때 말하기"])
    ]
    assert actions == [
        "고마웠던 사람 한 명에게 문자 한 줄 보내기",
        "다음에 만났을 때 고마웠던 일 하나 말하기",
    ]
    own = await propose(client, ["짧은 글로 전하기"], mode="direct", action="엄마에게 전화하기")
    assert waiting(own)["proposal"]["action"] == "엄마에게 전화하기"


@pytest.mark.parametrize(
    ("area", "preferences"),
    [
        ("RELATIONSHIPS", ["짧은 글로 전하기", "목소리로 이야기하기", "만났을 때 말하기"]),
        ("EDUCATION_CAREER", ["짧은 글 읽기", "예시 먼저 보기", "직접 한 번 해보기"]),
        ("RECREATION", ["집에서 혼자 즐기기", "밖에서 가볍게 둘러보기", "누군가와 함께 해보기"]),
        ("MIND_BODY_SPIRIT", ["가만히 쉬기", "가볍게 움직이기", "지금 느낌을 글로 적기"]),
        (
            "DAILY_RESPONSIBILITIES",
            ["눈에 보이는 한 곳부터", "늘 하던 일에 이어서", "순서를 먼저 정하고"],
        ),
    ],
)
def test_every_listed_preference_has_its_own_demo_action(area, preferences):
    values = ["", GRATITUDE, "서로의 이야기를 편하게 듣고 싶어요."]
    for value in values if area == "RELATIONSHIPS" else values[:1]:
        actions = [preferred_action(area, value, [preference]) for preference in preferences]
        assert None not in actions and len(set(actions)) == 3
    assert preferred_action(area, "", ["내가 정한 방식대로"]) is None


async def test_the_recent_experience_is_checked_but_never_stored(tmp_path):
    note = "퇴근길에 고맙다고 문자한 적이 있어요"
    async with opened(tmp_path) as (_, client):
        saved = await save_value(client, preference="짧은 글로 전하기", note=note)
        assert profile(saved)["preference"] == "짧은 글로 전하기"
    for path in tmp_path.glob("*.db"):
        with sqlite3.connect(path) as db:
            assert note not in "\n".join(db.iterdump()), path.name


@pytest.mark.parametrize("field", ["value", "preference", "action_candidate", "note"])
async def test_risky_text_opens_support_and_saves_nothing(api, field):
    _, client = api
    held = await save_value(client, **{field: "요즘 죽고 싶어요"})
    assert held["support_hold"] is True
    assert profile(held) is None and step(held) == "basics"


async def test_a_support_hold_blocks_saves_and_plan_approval(api):
    app, client = api
    await save_value(client)
    await get_ready(client)
    plan = await answer(client, await propose(client, []), "select")
    draft = waiting(plan)["draft"]
    app.state.container.support.enter_from_goal(plan["session_id"])

    held = await save_value(client, value="다른 가치로 바꾸고 싶어요.")
    assert held["operation"]["status"] == "HELD" and profile(held)["value"] == GRATITUDE
    body = {
        "request_id": uid(),
        "thread_id": plan["goal_workspace"]["run"]["thread_id"],
        "interrupt_id": waiting(plan)["interrupt_id"],
        "decision": {"action": "approve", "draft_id": draft["id"], "version": draft["version"]},
    }
    blocked = await client.post("/api/goals/resume", json=body)
    assert blocked.json()["error"]["code"] == "SUPPORT_HOLD"
    assert step((await client.get("/api/state")).json()) == "first_plan"


async def test_existing_users_continue_where_they_were(api):
    app, client = api
    settings = (await client.get("/api/state")).json()["experience"]["settings"]
    settings["onboarding_complete"] = True
    settings["value_profile"] = {
        "area": "RELATIONSHIPS",
        "value": GRATITUDE,
        "status": "VALUE_CONFIRMED",
    }
    value_only = await send(client, "preferences", {"settings": settings})
    assert step(value_only) == "readiness"

    await get_ready(client)
    done = await approve_first_plan(client)
    assert step(done) == "done"
    app.state.container.support.enter_from_goal(done["session_id"])
    assert step((await client.get("/api/state")).json()) == "done"

    # A plan approved before profiles existed still opens the world.
    with app.state.container.database.tx() as db:
        old = {k: v for k, v in settings.items() if k != "value_profile"}
        app.state.container.sessions.save_settings(db, done["session_id"], old)
    assert step((await client.get("/api/state")).json()) == "done"
