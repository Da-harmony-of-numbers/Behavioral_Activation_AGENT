"""The OpenAI Realtime call endpoint. The API key never leaves the server.

The browser sends its WebRTC offer here; the server adds the session settings and returns the
answer. https://developers.openai.com/api/docs/guides/voice-webrtc?api=realtime
"""

import hashlib
import json

import httpx

from app.core.errors import DomainError

CALLS = "https://api.openai.com/v1/realtime/calls"


class RealtimeCalls:
    def __init__(self, api_key: str | None, transport: httpx.AsyncBaseTransport | None = None):
        self.api_key, self.transport = api_key, transport

    @property
    def available(self) -> bool:
        return bool(self.api_key)

    async def create(self, sid: str, offer: str, session: dict) -> str:
        if not self.api_key:
            raise DomainError(
                "VOICE_UNAVAILABLE", "지금은 음성 대화를 쓸 수 없어요. 문자로 이어가 주세요.", 503
            )
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Accept": "application/sdp",
            # A stable ID that doesn't reveal the session token.
            "OpenAI-Safety-Identifier": hashlib.sha256(f"activator:{sid}".encode()).hexdigest(),
        }
        files = {
            "sdp": (None, offer, "application/sdp"),
            "session": (None, json.dumps(session, ensure_ascii=False), "application/json"),
        }
        try:
            async with httpx.AsyncClient(transport=self.transport, timeout=20) as client:
                response = await client.post(CALLS, headers=headers, files=files)
        except httpx.HTTPError as exc:
            raise DomainError(
                "VOICE_CONNECTION_FAILED", "음성 연결을 만들지 못했어요.", 502
            ) from exc
        if not response.is_success or not response.text.startswith("v=0"):
            raise DomainError("VOICE_CONNECTION_FAILED", "음성 연결을 만들지 못했어요.", 502)
        return response.text
