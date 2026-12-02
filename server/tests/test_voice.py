"""Voice calls with the player avatar: the server sets up the call and keeps text and voice in one conversation."""

import json
from email.parser import BytesParser
from email.policy import HTTP
from uuid import uuid4

import httpx
import pytest

from app.core.config import Settings
from app.domains.voice.realtime import RealtimeCalls
from app.main import create_app

OFFER = "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\n"
ANSWER = "v=0\r\no=- 3 4 IN IP4 127.0.0.1\r\ns=answer\r\n"


class OpenAI:
    """Stands in for POST /v1/realtime/calls and remembers what it was sent."""

    def __init__(self, status=201):
        self.status, self.requests = status, []

    def __call__(self, request: httpx.Request):
        self.requests.append(request)
        return httpx.Response(self.status, text=ANSWER if self.status < 300 else "{}")

    def sent(self):
        request = self.requests[-1]
        head = f"Content-Type: {request.headers['content-type']}\r\n\r\n".encode()
        parts = BytesParser(policy=HTTP).parsebytes(head + request.content).iter_parts()
        fields = {part.get_param("name", header="content-disposition"): part for part in parts}
        session = json.loads(fields["session"].get_content())
        offer = fields["sdp"].get_content()
        return request, offer.decode() if isinstance(offer, bytes) else offer, session


@pytest.fixture
async def api(tmp_path):
    upstream = OpenAI()
    app = create_app(
        Settings(data_dir=tmp_path),
        realtime=RealtimeCalls("test-key", httpx.MockTransport(upstream)),
    )
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        token = (await client.post("/api/sessions")).json()["access_token"]
        client.headers["Authorization"] = "Bearer " + token
        yield client, upstream, token


PROFILE = {"values": ["고마운 마음을 표현하고 싶어요."], "preferences": [], "routines": []}


async def send(client, path, body):
    response = await client.post("/api/goals/" + path, json={"request_id": str(uuid4()), **body})
    assert response.status_code == 200, response.text
    return response.json()


async def ready(client):
    """Finish the status check the way the web app does, so chat replies instead of asking."""
    state = await send(
        client, "start", {"intent": "HABIT_CHECK", "calendar_known": False, "profile": PROFILE}
    )
    run = state["goal_workspace"]["run"]
    stop = run["interrupts"][0]
    assert stop["reason"] == "SCREENING_REQUIRED"
    answers = {"request_id": str(uuid4()), "answers": [0, 1, 0, 0, 0, 0, 0, 0, 0]}
    assert (await client.post("/api/assessments", json=answers)).status_code == 200
    for action in ("update", "continue_safe"):
        state = await send(
            client,
            "resume",
            {
                "thread_id": run["thread_id"],
                "interrupt_id": stop["interrupt_id"],
                "decision": {"action": action},
            },
        )
        run = state["goal_workspace"]["run"]
        if not run["interrupts"]:
            break
        stop = run["interrupts"][0]
    assert run["result"]["status"] == "READY", run


async def chat(client, text):
    state = await send(
        client,
        "start",
        {"intent": "CHAT", "message": text, "calendar_known": False, "profile": PROFILE},
    )
    # The reply is saved to the conversation; the run shown in the app stays as it was.
    assert conversation(state)[-1][0] == "assistant", conversation(state)
    return state


async def call(client):
    return await client.post(
        "/api/voice/calls", content=OFFER, headers={"Content-Type": "application/sdp"}
    )


async def utter(client, *items):
    response = await client.post("/api/voice/utterances", json={"utterances": list(items)})
    assert response.status_code == 200, response.text
    return response.json()


def conversation(state):
    return [(m["role"], m["content"]) for m in state["experience"]["conversations"]]


async def test_call_returns_the_answer_and_sets_up_spinoza(api):
    client, upstream, token = api
    await ready(client)
    await chat(client, "친구한테 고맙다고 하고 싶어")
    response = await call(client)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/sdp")
    assert response.text == ANSWER

    request, offer, session = upstream.sent()
    assert str(request.url) == "https://api.openai.com/v1/realtime/calls"
    assert request.headers["authorization"] == "Bearer test-key"
    assert offer == OFFER
    # The safety ID is stable but doesn't reveal the session token.
    safety_id = request.headers["openai-safety-identifier"]
    assert len(safety_id) == 64 and token not in safety_id
    assert session["type"] == "realtime" and session["model"] == "gpt-realtime-2.1"
    assert session["audio"]["output"]["voice"] == "marin"
    turn = session["audio"]["input"]["turn_detection"]
    assert turn["type"] == "server_vad" and turn["interrupt_response"] and turn["create_response"]
    assert session["audio"]["input"]["transcription"]["language"] == "ko"
    assert [tool["name"] for tool in session["tools"]] == ["propose_action"]
    # The call continues the text conversation instead of starting over.
    assert "처음 마을에서 꾸민 ‘내 캐릭터’" in session["instructions"]
    assert "스피노자" not in session["instructions"]
    assert "사용자: 친구한테 고맙다고 하고 싶어" in session["instructions"]
    assert "되풀이하지 않는다" in session["instructions"]


async def test_call_without_a_key_offers_text_instead(tmp_path):
    app = create_app(Settings(data_dir=tmp_path, openai_api_key=None), realtime=RealtimeCalls(None))
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        token = (await client.post("/api/sessions")).json()["access_token"]
        client.headers["Authorization"] = "Bearer " + token
        response = await call(client)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "VOICE_UNAVAILABLE"


async def test_bad_offer_and_upstream_failure(api, tmp_path):
    client, upstream, _ = api
    response = await client.post(
        "/api/voice/calls", content="hello", headers={"Content-Type": "application/sdp"}
    )
    assert response.json()["error"]["code"] == "INVALID_OFFER"
    assert not upstream.requests
    upstream.status = 500
    response = await call(client)
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "VOICE_CONNECTION_FAILED"


async def test_calls_need_a_session(api):
    client, _, _ = api
    del client.headers["Authorization"]
    assert (await call(client)).status_code == 401


async def test_utterances_are_saved_once_and_cut_off_replies_leave_the_context(api):
    client, upstream, _ = api
    said = {"id": "item_user_1", "role": "user", "text": "지난번에 발표 연습을 도와줬거든"}
    reply = {
        "id": "item_reply_1",
        "role": "assistant",
        "text": "그날 같이 연습해 줘서 고마웠어로 시작해 볼까요?",
    }
    cut = {"id": "item_reply_2", "role": "assistant_interrupted", "text": "아니면 조금 더 길게"}
    state = await utter(client, said, reply, cut)
    # Sent again after a reconnect: still one message each.
    state = await utter(client, said, reply)
    assert conversation(state) == [
        ("user", said["text"]),
        ("assistant", reply["text"]),
        ("assistant_interrupted", cut["text"]),
    ]
    await call(client)
    instructions = upstream.sent()[2]["instructions"]
    assert said["text"] in instructions and reply["text"] in instructions
    assert cut["text"] not in instructions


async def test_only_the_users_words_start_support(api):
    client, _, _ = api
    notice = {
        "id": "item_reply_9",
        "role": "assistant",
        "text": "자살예방상담전화 109는 24시간 받아요.",
    }
    state = await utter(client, notice)
    assert state["support_hold"] is False
    risky = {"id": "item_user_9", "role": "user", "text": "요즘 죽고 싶다는 생각이 들어"}
    state = await utter(client, risky)
    assert state["support_hold"] is True
    # The risky words aren't kept, and calls wait until the person returns from support.
    assert ("user", risky["text"]) not in conversation(state)
    response = await call(client)
    assert response.status_code == 409 and response.json()["error"]["code"] == "SUPPORT_HOLD"


async def test_text_chat_sees_what_was_said_by_voice(api, monkeypatch):
    client, _, _ = api
    from app.domains.workflow.engine import main_graph

    seen = []
    original = main_graph.advise

    async def spy(ctx, role, data, schema, default, reader=None):
        seen.append(data)
        return await original(ctx, role, data, schema, default, reader)

    monkeypatch.setattr(main_graph, "advise", spy)
    await ready(client)
    await utter(client, {"id": "item_user_2", "role": "user", "text": "발표 연습을 도와줬어"})
    await chat(client, "그 친구한테 보낼 문장 같이 써 줘")
    assert {"role": "user", "content": "발표 연습을 도와줬어"} in seen[-1]["recent"]


async def test_utterance_ids_and_roles_are_checked(api):
    client, _, _ = api
    bad = await client.post(
        "/api/voice/utterances", json={"utterances": [{"id": "x y", "role": "user", "text": "a"}]}
    )
    assert bad.status_code == 422
    bad = await client.post(
        "/api/voice/utterances", json={"utterances": [{"id": "x", "role": "system", "text": "a"}]}
    )
    assert bad.status_code == 422


async def test_chat_leaves_a_waiting_plan_where_it_was(api):
    client, _, _ = api
    await ready(client)
    entry = {
        "area": "RELATIONSHIPS",
        "value": PROFILE["values"][0],
        "mode": "direct",
        "action": "친구에게 고맙다고 문자 보내기",
    }
    state = await send(
        client,
        "start",
        {
            "intent": "HABIT_SETUP",
            "calendar_known": False,
            "profile": PROFILE,
            "habit_entry": entry,
        },
    )
    waiting = state["goal_workspace"]["run"]
    assert waiting["interrupts"][0]["kind"] == "first_action"
    state = await chat(client, "이거 어떻게 시작하면 좋을까?")
    assert state["goal_workspace"]["run"]["thread_id"] == waiting["thread_id"]
    assert state["goal_workspace"]["run"]["interrupts"][0]["kind"] == "first_action"
    assert conversation(state)[-2:][0] == ("user", "이거 어떻게 시작하면 좋을까?")
