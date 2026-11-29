from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.core.dependencies import AppPipeline, SessionId
from app.domains.workspace.schemas import SessionView

from .schemas import (
    AdjustmentRequest,
    ChatRequest,
    DailyRequest,
    DecisionRequest,
    EventRequest,
    IntakeRequest,
    RecordEditRequest,
    ReviewRequest,
    VisitRequest,
    WeeklyRequest,
)
from .service import ActivityService

router = APIRouter(prefix="/api")


async def activity_service(request: Request) -> ActivityService:
    return request.app.state.container.activity


Activity = Annotated[ActivityService, Depends(activity_service)]


@router.post("/events", response_model=SessionView)
async def events(body: EventRequest, sid: SessionId, requests: AppPipeline, activity: Activity):
    return await requests.run(
        sid,
        "events",
        body.model_dump(mode="json"),
        activity.record_event,
        on_hold=activity.hold_event,
        status=activity.event_status,
    )


@router.post("/records", response_model=SessionView)
async def records(
    body: RecordEditRequest, sid: SessionId, requests: AppPipeline, activity: Activity
):
    return await requests.run(sid, "records", body.model_dump(mode="json"), activity.edit_record)


# The activity runtime behind the endpoints below has been retired. They still go through the
# pipeline, so safety and support holds come before WORKFLOW_UNAVAILABLE.


@router.post("/intake", response_model=SessionView)
async def intake(body: IntakeRequest, sid: SessionId, requests: AppPipeline, activity: Activity):
    return await requests.run(sid, "intake", body.model_dump(mode="json"), activity.retired)


@router.post("/daily", response_model=SessionView)
async def daily(body: DailyRequest, sid: SessionId, requests: AppPipeline, activity: Activity):
    return await requests.run(sid, "daily", body.model_dump(mode="json"), activity.retired)


@router.post("/decisions", response_model=SessionView)
async def decisions(
    body: DecisionRequest, sid: SessionId, requests: AppPipeline, activity: Activity
):
    return await requests.run(sid, "decisions", body.model_dump(mode="json"), activity.retired)


@router.post("/adjustments", response_model=SessionView)
async def adjustments(
    body: AdjustmentRequest, sid: SessionId, requests: AppPipeline, activity: Activity
):
    return await requests.run(sid, "adjustments", body.model_dump(mode="json"), activity.retired)


@router.post("/reviews", response_model=SessionView)
async def reviews(body: ReviewRequest, sid: SessionId, requests: AppPipeline, activity: Activity):
    return await requests.run(sid, "reviews", body.model_dump(mode="json"), activity.retired)


@router.post("/visits", response_model=SessionView)
async def visits(body: VisitRequest, sid: SessionId, requests: AppPipeline, activity: Activity):
    return await requests.run(sid, "visits", body.model_dump(mode="json"), activity.retired)


@router.post("/weekly", response_model=SessionView)
async def weekly(body: WeeklyRequest, sid: SessionId, requests: AppPipeline, activity: Activity):
    return await requests.run(sid, "weekly", body.model_dump(mode="json"), activity.retired)


@router.post("/chat", response_model=SessionView)
async def chat(body: ChatRequest, sid: SessionId, requests: AppPipeline, activity: Activity):
    return await requests.run(sid, "chat", body.model_dump(mode="json"), activity.retired)
