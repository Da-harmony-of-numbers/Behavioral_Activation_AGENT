from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.core.dependencies import GoalPipeline, SessionId
from app.domains.workspace.schemas import SessionView

from .schemas import GoalCalendarRequest
from .service import PlanningService

router = APIRouter(prefix="/api/goals")


async def planning_service(request: Request) -> PlanningService:
    return request.app.state.container.planning


@router.post("/calendar", response_model=SessionView)
async def goal_calendar(
    body: GoalCalendarRequest,
    sid: SessionId,
    requests: GoalPipeline,
    planning: Annotated[PlanningService, Depends(planning_service)],
):
    return await requests.run(
        sid, "calendar", body.model_dump(mode="json"), planning.add_calendar_event
    )
