from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.core.dependencies import AppPipeline, SessionId
from app.domains.workspace.schemas import SessionView

from .schemas import AssessmentRequest, CheckinRequest
from .service import WellbeingService

router = APIRouter(prefix="/api")


async def wellbeing_service(request: Request) -> WellbeingService:
    return request.app.state.container.wellbeing


Wellbeing = Annotated[WellbeingService, Depends(wellbeing_service)]


@router.post("/checkins", response_model=SessionView)
async def checkins(
    body: CheckinRequest, sid: SessionId, requests: AppPipeline, wellbeing: Wellbeing
):
    return await requests.run(sid, "checkins", body.model_dump(mode="json"), wellbeing.check_in)


@router.post("/assessments", response_model=SessionView)
async def assessments(
    body: AssessmentRequest, sid: SessionId, requests: AppPipeline, wellbeing: Wellbeing
):
    return await requests.run(sid, "assessments", body.model_dump(mode="json"), wellbeing.assess)
