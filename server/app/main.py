from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Body, Depends, FastAPI, Header, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver

from . import models as m
from .agent.llm import AnthropicProvider, DemoProvider
from .config import Settings
from .db import Database
from .errors import DomainError
from .guidance import GuidanceAnswer, GuidanceService, Question
from .service import WorkflowService


def create_app(settings: Settings | None = None, provider=None):
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app):
        db = Database(settings.data_dir)
        async with AsyncSqliteSaver.from_conn_string(
            str(settings.data_dir / "checkpoints.db")
        ) as saver:
            await saver.setup()
            selected = provider or (
                DemoProvider()
                if settings.model_provider == "demo"
                else AnthropicProvider(
                    settings.model_name,
                    settings.anthropic_api_key.get_secret_value()
                    if settings.anthropic_api_key
                    else None,
                )
            )
            app.state.service = WorkflowService(db, saver, selected, settings.model_provider)
            app.state.guidance = GuidanceService(app.state.service)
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

    async def session(request: Request, authorization: Annotated[str | None, Header()] = None):
        if not authorization or not authorization.startswith("Bearer "):
            raise DomainError("UNAUTHORIZED", "세션을 연결해 주세요.", 401)
        return request.app.state.service.store.authenticate(authorization[7:])

    Session = Annotated[str, Depends(session)]

    @app.get("/health")
    async def health():
        return {"status": "ok"}

    @app.post("/api/sessions", status_code=201, response_model=m.SessionCreated)
    async def create(request: Request):
        return request.app.state.service.store.create_session()

    @app.get("/api/state", response_model=m.SessionView)
    async def state(request: Request, sid: Session):
        return request.app.state.service.store.view(sid)

    # Each route exposes its own Pydantic request model to preserve the published contracts.
    def endpoint(path, model):
        async def post(body, request: Request, sid: Session):
            return await request.app.state.service.handle(sid, path, body.model_dump(mode="json"))

        post.__annotations__["body"] = model
        post.__name__ = path.replace("-", "_")
        app.post("/api/" + path, response_model=m.SessionView)(post)

    for path, model in {
        "intake": m.IntakeRequest,
        "daily": m.DailyRequest,
        "decisions": m.DecisionRequest,
        "events": m.EventRequest,
        "adjustments": m.AdjustmentRequest,
        "reviews": m.ReviewRequest,
        "records": m.RecordEditRequest,
        "visits": m.VisitRequest,
        "weekly": m.WeeklyRequest,
        "chat": m.ChatRequest,
        "support/resume": m.SupportResumeRequest,
        "checkins": m.CheckinRequest,
        "assessments": m.AssessmentRequest,
        "preferences": m.PreferencesRequest,
        "schedules": m.ScheduleRequest,
        "notification-acks": m.NotificationAck,
    }.items():
        endpoint(path, model)

    @app.get("/api/guidance", response_model=Question)
    async def guidance(request: Request, sid: Session):
        return request.app.state.guidance.get(sid)

    @app.post("/api/guidance/answers", response_model=Question)
    async def answers(body: GuidanceAnswer, request: Request, sid: Session):
        return await request.app.state.guidance.answer(sid, body.model_dump(mode="json"))

    @app.get("/api/effects", response_model=m.EffectsView)
    async def effects(request: Request, sid: Session):
        return request.app.state.service.effects(sid)

    @app.post("/api/effects/{effect_id}/ack", response_model=m.EffectAckView)
    async def ack(
        effect_id: str,
        request: Request,
        sid: Session,
        body: Annotated[m.EffectAck | None, Body()] = None,
    ):
        return request.app.state.service.acknowledge_effect(
            sid, effect_id, (body or m.EffectAck()).model_dump(mode="json")
        )

    @app.get("/api/export")
    async def export(request: Request, sid: Session):
        return request.app.state.service.store.view(sid)

    @app.delete("/api/session", status_code=204)
    async def delete(request: Request, sid: Session):
        await request.app.state.service.delete_session(sid)
        return Response(status_code=204)

    return app


app = create_app()
