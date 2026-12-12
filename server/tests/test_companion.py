"""Mission companions: drafted by the role provider, with rules when it's unavailable."""

from uuid import uuid4

import httpx
import pytest

from app.core.config import Settings
from app.domains.companion.schemas import CompanionDraft, Quote
from app.main import create_app


class FailingRoles:
    async def generate(self, role, task, data, schema):
        raise TimeoutError("model is slow")


class EchoRoles:
    """Answers like a model would, so the provider path is used."""

    def __init__(self):
        self.calls = []

    async def generate(self, role, task, data, schema):
        self.calls.append((task, data))
        if schema is CompanionDraft:
            return CompanionDraft(
                name="해솔",
                role="산책 안내인",
                greeting="한 바퀴만 같이 걸어요.",
                hair="long",
                outfit="blue",
                prop="ball",
            )
        return Quote(text="오늘의 한 걸음이 내일의 길이 돼요.")


async def client_for(tmp_path, roles):
    app = create_app(Settings(data_dir=tmp_path), roles=roles)
    context = app.router.lifespan_context(app)
    await context.__aenter__()
    client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
    creds = (await client.post("/api/sessions")).json()
    client.headers["Authorization"] = "Bearer " + creds["access_token"]
    return client, context


@pytest.mark.parametrize("roles", [None, FailingRoles()])
async def test_rules_answer_when_no_model_helps(tmp_path, roles):
    client, context = await client_for(tmp_path, roles)
    try:
        draft = await client.post("/api/companions/draft", json={"title": "10분 산책하기"})
        assert draft.status_code == 200, draft.text
        assert draft.json()["role"] == "산책길 친구"
        body = {"title": "10분 산책하기", "role": "산책길 친구", "day": "2026-12-01"}
        first = await client.post("/api/companions/quote", json=body)
        again = await client.post("/api/companions/quote", json=body)
        assert first.status_code == 200 and first.json() == again.json()
    finally:
        await client.aclose()
        await context.__aexit__(None, None, None)


async def test_model_drafts_companion_and_quote(tmp_path):
    roles = EchoRoles()
    client, context = await client_for(tmp_path, roles)
    try:
        draft = await client.post(
            "/api/companions/draft", json={"title": "책 한 쪽 읽기", "area": "EDUCATION_CAREER"}
        )
        assert draft.json()["name"] == "해솔"
        quote = await client.post(
            "/api/companions/quote",
            json={"title": "책 한 쪽 읽기", "role": "책방 지기", "day": "2026-12-01"},
        )
        assert quote.json()["text"].startswith("오늘의")
        assert roles.calls[0][1] == {"mission": "책 한 쪽 읽기", "area": "EDUCATION_CAREER"}
    finally:
        await client.aclose()
        await context.__aexit__(None, None, None)


async def test_companions_stay_quiet_during_support(tmp_path):
    client, context = await client_for(tmp_path, None)
    try:
        held = await client.post("/api/events", json={"event_id": str(uuid4()), "kind": "help"})
        assert held.json()["support_hold"]
        draft = await client.post("/api/companions/draft", json={"title": "산책"})
        assert draft.status_code == 409 and draft.json()["error"]["code"] == "SUPPORT_HOLD"
        unauthorized = await httpx.AsyncClient(
            transport=client._transport, base_url="http://test"
        ).post("/api/companions/draft", json={"title": "산책"})
        assert unauthorized.status_code == 401
    finally:
        await client.aclose()
        await context.__aexit__(None, None, None)
