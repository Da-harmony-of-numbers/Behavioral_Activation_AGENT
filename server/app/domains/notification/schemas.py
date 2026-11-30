from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import Field

from app.core.schemas import StrictModel


class ScheduleRequest(StrictModel):
    plan_id: UUID = Field(...)
    plan_version: int = Field(..., ge=1.0)
    request_id: UUID = Field(...)
    scheduled_at: datetime = Field(...)


class NotificationAck(StrictModel):
    notification_id: str = Field(...)
    request_id: UUID = Field(...)


class NotificationView(StrictModel):
    due_at: str = Field(...)
    expires_at: str = Field(...)
    id: str = Field(...)
    plan_id: str = Field(...)
    plan_version: int = Field(...)
    status: str = Field(...)


class EffectAck(StrictModel):
    request_id: UUID | None = None
    status: Literal["SUCCEEDED", "FAILED", "EXPIRED", "HELD"] = "SUCCEEDED"
    retryable: bool = False
    reason: str = Field("", max_length=200)


class EffectView(StrictModel):
    effect_id: str
    kind: str
    target: Literal["app", "notification"]
    payload: dict
    plan_id: str | None
    plan_version: int | None
    expires_at: str | None
    policy_version: int
    safety_epoch: int


class EffectsView(StrictModel):
    effects: list[EffectView]
    safety_epoch: int
    support_hold: bool


class EffectAckView(StrictModel):
    ok: bool
    status: str
