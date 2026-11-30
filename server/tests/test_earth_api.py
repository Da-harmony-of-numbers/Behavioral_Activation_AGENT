from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from test_goal_api import api, decision, plan_request, post, uid  # noqa: F401


async def test_world_decision_receipt_and_support(api):  # noqa: F811
    app, client, creds = api
    user = creds["session_id"]
    db = app.state.container.goals.connection
    day = (datetime.now(ZoneInfo("Asia/Seoul")).date() - timedelta(days=8)).isoformat()
    db.execute(
        "UPDATE earth_voyages SET policy_version=1, anchor=?, origin=? WHERE user=?",
        (day, day, user),
    )
    db.execute(
        "INSERT INTO earth_opportunities(user,plan,world,day,title,habit,done_day) VALUES(?,?,1,?,?,?,?)",
        (user, "source", day, "친구에게 안부 보내기", "친구", day),
    )
    body = {"request_id": uid(), "world": 1, "action": "depart", "plan_id": "other"}
    assert (await client.post("/api/goals/world", json=body)).status_code == 409
    body.update(request_id=uid(), plan_id="source")
    first = await post(client, "world", body)
    again = await post(client, "world", body)
    assert (
        first["goal_workspace"]["earth"]["number"]
        == again["goal_workspace"]["earth"]["number"]
        == 2
    )
    assert again["operation"]["replayed"]
    assert (
        await client.post("/api/goals/world", json={**body, "request_id": uid()})
    ).status_code == 409
    app.state.container.support.enter_from_goal(user)
    hold = await client.post(
        "/api/goals/world", json={"request_id": uid(), "action": "begin", "world": 0}
    )
    assert hold.status_code == 409


async def test_explicit_calendar_task_counts_once(api):  # noqa: F811
    app, client, creds = api
    start = datetime.now(UTC) + timedelta(hours=2)
    requested = plan_request(
        windows=[{"start": start.isoformat(), "end": (start + timedelta(hours=3)).isoformat()}]
    )
    view = await post(client, "start", requested)
    view = await post(client, "resume", decision(view))
    plan = view["goal_workspace"]["plans"][0]
    assert view["goal_workspace"]["earth"]["week"]["agreed"] == 0
    prefs = (await client.get("/api/state")).json()["experience"]["settings"]
    prefs["value_profile"] = {
        "status": "VALUE_CONFIRMED",
        "area": "EDUCATION_CAREER",
        "value": "배운 내용을 이어가기",
    }
    assert (
        await client.post("/api/preferences", json={"request_id": uid(), "settings": prefs})
    ).status_code == 200
    request = {
        "world": 1,
        "action": "link",
        "request_id": uid(),
        "plan_id": plan["id"],
        "task_id": "study",
    }
    linked = await post(client, "world", request)
    assert linked["goal_workspace"]["earth"]["week"]["agreed"] == 1
    again = await post(client, "world", request)
    assert again["goal_workspace"]["earth"]["week"]["agreed"] == 1
    for step in plan["steps"]:
        view = await post(
            client,
            "complete",
            {
                "plan_id": plan["id"],
                "version": plan["version"],
                "step_id": step["id"],
                "event_id": uid(),
                "occurred_at": datetime.now(UTC).isoformat(),
            },
        )
    assert view["goal_workspace"]["earth"]["practice_days"] == 1
    assert view["goal_workspace"]["earth"]["repeat_days"] == 0
