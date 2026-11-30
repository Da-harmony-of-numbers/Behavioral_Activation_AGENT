from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.core.dependencies import GoalPipeline, SessionId
from app.domains.workspace.schemas import SessionView

from .recovery import SupportReturn
from .schemas import SupportReturnRequest

router = APIRouter(prefix="/api/goals")


async def support_return(request: Request) -> SupportReturn:
    return request.app.state.container.support_return


@router.post("/support-return", response_model=SessionView)
async def goal_return(
    body: SupportReturnRequest,
    sid: SessionId,
    requests: GoalPipeline,
    recovery: Annotated[SupportReturn, Depends(support_return)],
):
    return await requests.run(
        sid,
        "return",
        body.model_dump(mode="json"),
        recovery.apply,
        applied=recovery.applied,
    )
