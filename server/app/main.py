from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Body, Depends, FastAPI, Header, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver

from goal_workflow.models import GoalRequest
from goal_workflow.store import Conflict

from . import models as m
from .config import Settings
from .db import Database
from .errors import DomainError
from .goal_models import (
    EarthRequest,
    GoalCalendarRequest,
    GoalCompletionRequest,
    GoalDepartureRequest,
    GoalExperienceRequest,
    GoalResumeRequest,
    SupportReturnRequest,
)
from .goal_service import GoalService
from .service import WorkflowService


def create_app(settings: Settings | None = None, *, roles=None):
    settings = settings or Settings()

    if roles is None and settings.habit_model:
        from langchain_anthropic import ChatAnthropic

        from goal_workflow.providers import LangChainRoles

        roles = LangChainRoles(ChatAnthropic(model=settings.habit_model, max_retries=1, timeout=25))

    @asynccontextmanager
    async def lifespan(app):
        db = Database(settings.data_dir)
        app.state.service = WorkflowService(db)
        async with AsyncSqliteSaver.from_conn_string(
            str(settings.data_dir / "goal-checkpoints.db")
        ) as saver:
            app.state.goals = GoalService(settings.data_dir, app.state.service, saver, roles=roles)
            try:
                yield
            finally:
                app.state.goals.store.close()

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
        created = request.app.state.service.store.create_session()
        request.app.state.goals.begin_earth(created["session_id"])
        return created

    @app.get("/api/state", response_model=m.SessionView)
    async def state(request: Request, sid: Session):
        return await request.app.state.goals.state(sid)

    # Each route exposes its own Pydantic request model to preserve the published contracts.
    def endpoint(path, model):
        async def post(body, request: Request, sid: Session):
            result = await request.app.state.service.handle(sid, path, body.model_dump(mode="json"))
            return {
                **await request.app.state.goals.state(sid),
                "operation": result.get("operation"),
            }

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
        "checkins": m.CheckinRequest,
        "assessments": m.AssessmentRequest,
        "preferences": m.PreferencesRequest,
        "schedules": m.ScheduleRequest,
        "notification-acks": m.NotificationAck,
    }.items():
        endpoint(path, model)

    def goal_endpoint(path, action, model):
        async def post(body, request: Request, sid: Session):
            return await request.app.state.goals.handle(sid, action, body.model_dump(mode="json"))

        post.__annotations__["body"] = model
        post.__name__ = "goal_" + action
        app.post("/api/goals/" + path, response_model=m.SessionView)(post)

    for path, action, model in [
        ("start", "start", GoalRequest),
        ("resume", "resume", GoalResumeRequest),
        ("complete", "complete", GoalCompletionRequest),
        ("experience", "experience", GoalExperienceRequest),
        ("world", "world", EarthRequest),
        ("calendar", "calendar", GoalCalendarRequest),
        ("depart", "depart", GoalDepartureRequest),
        ("support-return", "return", SupportReturnRequest),
    ]:
        goal_endpoint(path, action, model)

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
        return await request.app.state.goals.state(sid)

    @app.delete("/api/session", status_code=204)
    async def delete(request: Request, sid: Session):
        await request.app.state.goals.delete(sid)
        return Response(status_code=204)

    return app


app = create_app()
