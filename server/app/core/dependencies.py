"""FastAPI dependencies shared by the controllers.

They're async because FastAPI runs sync dependencies in a worker thread.
"""

from typing import Annotated

from fastapi import Depends, Header, Request

from app.core.errors import DomainError
from app.core.idempotency.app_requests import AppRequests
from app.core.idempotency.goal_requests import GoalRequests


async def current_session(
    request: Request, authorization: Annotated[str | None, Header()] = None
) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise DomainError("UNAUTHORIZED", "세션을 연결해 주세요.", 401)
    return request.app.state.container.sessions.authenticate(authorization[7:])


async def app_requests(request: Request) -> AppRequests:
    return request.app.state.container.app_requests


async def goal_requests(request: Request) -> GoalRequests:
    return request.app.state.container.goal_requests


SessionId = Annotated[str, Depends(current_session)]
AppPipeline = Annotated[AppRequests, Depends(app_requests)]
GoalPipeline = Annotated[GoalRequests, Depends(goal_requests)]
