from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response

from app.core.dependencies import AppPipeline, SessionId
from app.domains.workspace.schemas import SessionView

from .lifecycle import SessionLifecycle
from .onboarding import OnboardingService
from .preferences import PreferencesService
from .schemas import OnboardingRequest, PreferencesRequest, SessionCreated

router = APIRouter(prefix="/api")


async def lifecycle_service(request: Request) -> SessionLifecycle:
    return request.app.state.container.lifecycle


async def preferences_service(request: Request) -> PreferencesService:
    return request.app.state.container.preferences


async def onboarding_service(request: Request) -> OnboardingService:
    return request.app.state.container.onboarding


Lifecycle = Annotated[SessionLifecycle, Depends(lifecycle_service)]
PreferencesUpdates = Annotated[PreferencesService, Depends(preferences_service)]


@router.post("/sessions", status_code=201, response_model=SessionCreated)
async def create(lifecycle: Lifecycle):
    return lifecycle.create()


@router.post("/preferences", response_model=SessionView)
async def preferences(
    body: PreferencesRequest, sid: SessionId, requests: AppPipeline, service: PreferencesUpdates
):
    return await requests.run(sid, "preferences", body.model_dump(mode="json"), service.update)


@router.post("/onboarding", response_model=SessionView)
async def onboarding(
    body: OnboardingRequest,
    sid: SessionId,
    requests: AppPipeline,
    service: Annotated[OnboardingService, Depends(onboarding_service)],
):
    return await requests.run(sid, "onboarding", body.model_dump(mode="json"), service.save)


@router.delete("/session", status_code=204)
async def delete(sid: SessionId, lifecycle: Lifecycle):
    await lifecycle.delete(sid)
    return Response(status_code=204)
