from typing import Annotated

from fastapi import APIRouter, Body, Depends, Request

from app.core.dependencies import AppPipeline, SessionId
from app.domains.workspace.schemas import SessionView

from .schemas import EffectAck, EffectAckView, EffectsView, NotificationAck, ScheduleRequest
from .service import NotificationService

router = APIRouter(prefix="/api")


async def notification_service(request: Request) -> NotificationService:
    return request.app.state.container.notifications


Notifications = Annotated[NotificationService, Depends(notification_service)]


@router.post("/schedules", response_model=SessionView)
async def schedules(
    body: ScheduleRequest, sid: SessionId, requests: AppPipeline, notifications: Notifications
):
    return await requests.run(
        sid, "schedules", body.model_dump(mode="json"), notifications.schedule
    )


@router.post("/notification-acks", response_model=SessionView)
async def notification_acks(
    body: NotificationAck, sid: SessionId, requests: AppPipeline, notifications: Notifications
):
    return await requests.run(
        sid, "notification-acks", body.model_dump(mode="json"), notifications.acknowledge
    )


@router.get("/effects", response_model=EffectsView)
async def effects(sid: SessionId, notifications: Notifications):
    return notifications.effects(sid)


@router.post("/effects/{effect_id}/ack", response_model=EffectAckView)
async def ack(
    effect_id: str,
    sid: SessionId,
    notifications: Notifications,
    body: Annotated[EffectAck | None, Body()] = None,
):
    return notifications.acknowledge_effect(
        sid, effect_id, (body or EffectAck()).model_dump(mode="json")
    )
