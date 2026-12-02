from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.container import open_container
from app.core.config import Settings
from app.core.errors import Conflict, DomainError
from app.domains.activity.controller import router as activity
from app.domains.companion.controller import router as companion
from app.domains.notification.controller import router as notification
from app.domains.planning.controller import router as planning
from app.domains.practice.controller import router as practice
from app.domains.session.controller import router as session
from app.domains.support.controller import router as support
from app.domains.voice.controller import router as voice
from app.domains.voice.realtime import RealtimeCalls
from app.domains.wellbeing.controller import router as wellbeing
from app.domains.workflow.controller import router as workflow
from app.domains.workflow.engine.providers import LangChainRoles
from app.domains.workspace.controller import router as workspace
from app.domains.world.controller import router as world

ROUTERS = [
    session,
    workspace,
    activity,
    wellbeing,
    notification,
    workflow,
    planning,
    practice,
    world,
    support,
    voice,
    companion,
]


def create_app(settings: Settings | None = None, *, roles=None, realtime=None):
    settings = settings or Settings()

    if roles is None and settings.habit_model:
        # Optional dependency: the default demo provider doesn't need it.
        from langchain_anthropic import ChatAnthropic

        roles = LangChainRoles(ChatAnthropic(model=settings.habit_model, max_retries=1, timeout=25))

    @asynccontextmanager
    async def lifespan(app):
        calls = realtime or RealtimeCalls(settings.openai_api_key)
        voice_settings = {
            "model": settings.realtime_model,
            "voice": settings.realtime_voice,
            "transcription": settings.realtime_transcription,
        }
        async with open_container(
            settings.data_dir, roles, calls, voice_settings, care_checks=settings.care_checks
        ) as container:
            app.state.container = container
            yield

    app = FastAPI(title="느루 API", version="0.2.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins.split(","),
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.exception_handler(DomainError)
    async def domain_error(request, exc):
        return JSONResponse(
            status_code=exc.status, content={"error": {"code": exc.code, "message": exc.message}}
        )

    @app.exception_handler(Conflict)
    async def goal_conflict(request, exc):
        return JSONResponse(
            status_code=409,
            content={
                "error": {"code": str(exc), "message": "현재 계획과 입력을 다시 확인해 주세요."}
            },
        )

    @app.get("/health")
    async def health():
        return {"status": "ok"}

    for router in ROUTERS:
        app.include_router(router)
    return app


app = create_app()
