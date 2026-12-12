from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.core.dependencies import GoalPipeline, SessionId
from app.domains.workspace.schemas import SessionView

from .schemas import GoalCompletionRequest, GoalExperienceRequest
from .service import PracticeService

router = APIRouter(prefix="/api/goals")


async def practice_service(request: Request) -> PracticeService:
    return request.app.state.container.practice


Practice = Annotated[PracticeService, Depends(practice_service)]


@router.post("/complete", response_model=SessionView)
async def goal_complete(
    body: GoalCompletionRequest, sid: SessionId, requests: GoalPipeline, practice: Practice
):
    return await requests.run(sid, "complete", body.model_dump(mode="json"), practice.complete_step)


@router.post("/experience", response_model=SessionView)
async def goal_experience(
    body: GoalExperienceRequest, sid: SessionId, requests: GoalPipeline, practice: Practice
):
    return await requests.run(
        sid, "experience", body.model_dump(mode="json"), practice.record_experience
    )
