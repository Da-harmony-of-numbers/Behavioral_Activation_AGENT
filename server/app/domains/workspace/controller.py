from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.core.dependencies import SessionId

from .schemas import SessionView
from .service import WorkspaceService

router = APIRouter(prefix="/api")


async def workspace_service(request: Request) -> WorkspaceService:
    return request.app.state.container.workspace


Workspace = Annotated[WorkspaceService, Depends(workspace_service)]


@router.get("/state", response_model=SessionView)
async def state(sid: SessionId, workspace: Workspace):
    return await workspace.state(sid)


@router.get("/export")
async def export(sid: SessionId, workspace: Workspace):
    return await workspace.state(sid)
