from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response

from app.core.dependencies import SessionId
from app.domains.workspace.schemas import SessionView

from .schemas import UtterancesRequest
from .service import VoiceService

router = APIRouter(prefix="/api/voice")


async def voice_service(request: Request) -> VoiceService:
    return request.app.state.container.voice


Voice = Annotated[VoiceService, Depends(voice_service)]

SDP = {"content": {"application/sdp": {"schema": {"type": "string"}}}}


@router.post(
    "/calls",
    response_class=Response,
    openapi_extra={"requestBody": {"required": True, **SDP}},
    responses={200: {**SDP, "description": "WebRTC answer"}},
)
async def voice_call(request: Request, sid: SessionId, voice: Voice):
    """Start a voice call: the body is the browser's WebRTC offer, the reply is the answer."""
    offer = (await request.body()).decode("utf-8", "replace")
    return Response(await voice.call(sid, offer), media_type="application/sdp")


@router.post("/utterances", response_model=SessionView)
async def voice_utterances(body: UtterancesRequest, sid: SessionId, voice: Voice):
    return await voice.save(sid, body.model_dump(mode="json")["utterances"])
