from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.core.dependencies import GoalPipeline, SessionId
from app.domains.workspace.schemas import SessionView

from .schemas import GoalRequest, GoalResumeRequest
from .service import WorkflowService

router = APIRouter(prefix="/api/goals")


async def workflow_service(request: Request) -> WorkflowService:
    return request.app.state.container.workflow


Workflow = Annotated[WorkflowService, Depends(workflow_service)]


@router.post("/start", response_model=SessionView)
async def goal_start(body: GoalRequest, sid: SessionId, requests: GoalPipeline, workflow: Workflow):
    return await requests.run(sid, "start", body.model_dump(mode="json"), workflow.start)


@router.post("/resume", response_model=SessionView)
async def goal_resume(
    body: GoalResumeRequest, sid: SessionId, requests: GoalPipeline, workflow: Workflow
):
    return await requests.run(sid, "resume", body.model_dump(mode="json"), workflow.resume)
