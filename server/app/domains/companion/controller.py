from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.core.dependencies import SessionId

from .schemas import CompanionDraft, CompanionRequest, Quote, QuoteRequest
from .service import CompanionService

router = APIRouter(prefix="/api/companions")


async def companion_service(request: Request) -> CompanionService:
    return request.app.state.container.companions


Companions = Annotated[CompanionService, Depends(companion_service)]


@router.post("/draft", response_model=CompanionDraft)
async def companion_draft(body: CompanionRequest, sid: SessionId, companions: Companions):
    return await companions.draft(sid, body)


@router.post("/quote", response_model=Quote)
async def companion_quote(body: QuoteRequest, sid: SessionId, companions: Companions):
    return await companions.quote(sid, body)
