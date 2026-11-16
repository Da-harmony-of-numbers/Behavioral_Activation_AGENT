"""Typed API contracts preserved from docs/contracts/openapi.json."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ActivityOption(StrictModel):
    burden: int = Field(..., ge=1.0, le=5.0)
    description: str = Field(..., min_length=1, max_length=300)
    duration_minutes: int = Field(..., ge=1.0, le=60.0)
    place: str = Field(..., min_length=1, max_length=80)
    rationale: str = Field(..., min_length=1, max_length=200)
    title: str = Field(..., min_length=1, max_length=80)
    value: Literal["relationships", "health", "space", "enjoyment", "learning", "mind"] = Field(...)


class AdjustmentRequest(StrictModel):
    barrier: str = Field("", max_length=500)
    choice: Literal["REST", "SCALE_DOWN", "CHANGE"] = Field(...)
    scope: Literal["plan", "day"] = "plan"
    plan_id: UUID | None = None
    plan_version: int | None = Field(None, ge=1)
    request_id: UUID = Field(...)

    @model_validator(mode="after")
    def target(self):
        if self.scope == "plan" and (self.plan_id is None or self.plan_version is None):
            raise ValueError("plan scope requires a plan reference")
        if self.scope == "day" and (self.plan_id is not None or self.plan_version is not None):
            raise ValueError("day scope has no plan reference")
        return self


class AssessmentRequest(StrictModel):
    answers: list[Annotated[int, Field(ge=0, le=3)]] = Field(..., min_length=9, max_length=9)
    request_id: UUID = Field(...)


class AssessmentView(StrictModel):
    created_at: str = Field(...)
    id: str = Field(...)
    item9: int = Field(...)
    total: int = Field(...)


class ChatRequest(StrictModel):
    message: str = Field(..., min_length=1, max_length=2000)
    request_id: UUID = Field(...)


class CheckinRequest(StrictModel):
    suggest_activity: bool = False
    occurred_at: datetime | None = None
    energy: Annotated[int, Field(ge=1.0, le=5.0)] | None = Field(None)
    mood: Annotated[int, Field(ge=1.0, le=5.0)] | None = Field(None)
    note: str = Field("", max_length=300)
    request_id: UUID = Field(...)


class CheckinView(StrictModel):
    created_at: str = Field(...)
    energy: int | None = Field(...)
    id: str = Field(...)
    local_date: str = Field(...)
    mood: int | None = Field(...)
    note: str = Field(...)


class DecisionRequest(StrictModel):
    adjustment: Literal["MAINTAIN", "SCALE_DOWN", "CHANGE"] = Field("SCALE_DOWN")
    alternative_index: Annotated[int, Field(ge=0.0, le=1.0)] | None = Field(None)
    decision: Literal["approve", "revise", "cancel"] = Field(...)
    note: str = Field("", max_length=500)
    plan_id: UUID = Field(...)
    plan_version: int = Field(..., ge=1.0)
    request_id: UUID = Field(...)


class DeviceIssue(StrictModel):
    created_at: str = Field(...)
    id: str = Field(...)
    resolution: str = Field(...)


class EventRequest(StrictModel):
    event_id: UUID = Field(...)
    kind: Literal["complete", "pet", "skip", "help"] = Field(...)
    occurred_at: datetime | None = Field(None)
    plan_id: UUID | None = Field(None)
    plan_version: Annotated[int, Field(ge=1.0)] | None = Field(None)
    source: Literal["app", "simulator", "clicker"] = Field("app")


class ExperienceView(StrictModel):
    assessments: list[AssessmentView] = Field(default_factory=list)
    barrier_plan_id: str | None = Field(None)
    checkins: list[CheckinView] = Field(default_factory=list)
    conversations: list[MessageView] = Field(default_factory=list)
    days_away: int = Field(0)
    device_issues: list[DeviceIssue] = Field(default_factory=list)
    notifications: list[NotificationView] = Field(default_factory=list)
    phq9_due: bool = Field(True)
    resting: bool = Field(False)
    settings: Preferences = Field(default_factory=lambda: Preferences())
    skip_count: int = Field(0)
    weekly: WeeklyResult | None = Field(None)


class HistoryItem(StrictModel):
    received_at: str | None = None
    created_at: datetime = Field(...)
    details: RecordDetails = Field(default_factory=lambda: RecordDetails())
    event_id: str = Field(...)
    outcome: Literal["COMPLETED", "PARTIAL", "NOT_COMPLETED", "PAUSED"] = Field(...)
    plan_id: str = Field(...)
    plan_version: int = Field(...)
    source: Literal["app", "simulator", "clicker"] = Field(...)
    title: str = Field(...)


class IntakeRequest(StrictModel):
    profile: Profile = Field(...)
    request_id: UUID = Field(...)


class MessageView(StrictModel):
    content: str = Field(...)
    created_at: str = Field(...)
    id: str = Field(...)
    role: str = Field(...)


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


class PlanView(StrictModel):
    alternatives: list[ActivityOption] = Field(default_factory=list, max_length=2)
    burden: int = Field(..., ge=1.0, le=5.0)
    created_at: datetime = Field(...)
    description: str = Field(..., min_length=1, max_length=300)
    duration_minutes: int = Field(..., ge=1.0, le=60.0)
    place: str = Field(..., min_length=1, max_length=80)
    plan_id: str = Field(...)
    plan_version: int = Field(...)
    rationale: str = Field(..., min_length=1, max_length=200)
    review: ReviewResult | None = Field(None)
    status: Literal[
        "DRAFT", "CONFIRMED", "COMPLETED", "PARTIAL", "NOT_COMPLETED", "PAUSED", "CANCELLED"
    ] = Field(...)
    title: str = Field(..., min_length=1, max_length=80)
    value: Literal["relationships", "health", "space", "enjoyment", "learning", "mind"] = Field(...)


class Preferences(StrictModel):
    haptics: bool = Field(True)
    notification_enabled: bool = Field(False)
    onboarding_complete: bool = Field(False)
    pet_name: str = Field("느루", min_length=1, max_length=20)
    quiet_end: str = Field("09:00", pattern="^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    quiet_start: str = Field("21:00", pattern="^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    reduced_motion: bool = Field(False)
    reminder_time: str = Field("18:00", pattern="^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    timezone: str = Field("Asia/Seoul")
    tone: Literal["calm", "friendly"] = Field("calm")


class PreferencesRequest(StrictModel):
    request_id: UUID = Field(...)
    settings: Preferences = Field(...)


class Profile(StrictModel):
    available_minutes: int = Field(10, ge=1.0, le=60.0)
    energy: Annotated[int, Field(ge=1.0, le=5.0)] | None = Field(None)
    goal: str = Field(..., min_length=1, max_length=300)
    place: str = Field("집 근처", min_length=1, max_length=80)
    values: list[Literal["relationships", "health", "space", "enjoyment", "learning", "mind"]] = (
        Field(..., min_length=1, max_length=3)
    )


class RecordDetails(StrictModel):
    actual_minutes: Annotated[int, Field(ge=0.0, le=1440.0)] | None = Field(None)
    barrier: str = Field("", max_length=500)
    importance: Annotated[int, Field(ge=1.0, le=5.0)] | None = Field(None)
    mood_after: Annotated[int, Field(ge=1.0, le=5.0)] | None = Field(None)
    mood_before: Annotated[int, Field(ge=1.0, le=5.0)] | None = Field(None)
    pleasure: Annotated[int, Field(ge=1.0, le=5.0)] | None = Field(None)


class RecordEditRequest(StrictModel):
    details: RecordDetails = Field(default_factory=lambda: RecordDetails())
    event_id: UUID = Field(...)
    outcome: Literal["COMPLETED", "PARTIAL", "NOT_COMPLETED", "PAUSED"] = Field(...)
    request_id: UUID = Field(...)


class ReviewRequest(StrictModel):
    create_next_plan: bool = Field(False)
    experience: str = Field("", max_length=1000)
    plan_id: UUID = Field(...)
    plan_version: int = Field(..., ge=1.0)
    request_id: UUID = Field(...)


class ReviewResult(StrictModel):
    adjustment: Literal["MAINTAIN", "SCALE_DOWN", "CHANGE"] = Field(...)
    barrier: str = Field("", max_length=200)
    summary: str = Field(..., min_length=1, max_length=300)


class ScheduleRequest(StrictModel):
    plan_id: UUID = Field(...)
    plan_version: int = Field(..., ge=1.0)
    request_id: UUID = Field(...)
    scheduled_at: datetime = Field(...)


class SessionCreated(StrictModel):
    access_token: str = Field(...)
    session_id: str = Field(...)


class OperationReceipt(StrictModel):
    request_id: str
    status: Literal["APPLIED", "DUPLICATE", "NEEDS_CONFIRMATION", "HELD"]
    replayed: bool = False


class DailyRequest(StrictModel):
    request_id: UUID
    action: Literal["show", "next"] = "show"


class EffectAck(StrictModel):
    request_id: UUID | None = None
    status: Literal["SUCCEEDED", "FAILED", "EXPIRED", "HELD"] = "SUCCEEDED"
    retryable: bool = False
    reason: str = Field("", max_length=200)


class EffectView(StrictModel):
    effect_id: str
    kind: str
    target: Literal["app", "clicker", "notification"]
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


class SessionView(StrictModel):
    support_revision: int = 0
    state_revision: int = 0
    operation: OperationReceipt | None = None
    active_plan: PlanView | None = Field(None)
    experience: ExperienceView = Field(default_factory=lambda: ExperienceView())
    growth: int = Field(...)
    history: list[HistoryItem] = Field(...)
    message: str = Field(...)
    mode: Literal["demo", "anthropic"] = Field(...)
    plan: PlanView | None = Field(...)
    profile: Profile | None = Field(...)
    session_id: str = Field(...)
    support_hold: bool = Field(...)
    support_reason: str | None = Field(...)
    trace: list[TraceItem] = Field(...)


class TraceItem(StrictModel):
    created_at: datetime = Field(...)
    detail: str = Field(...)
    node: str = Field(...)


class SupportResumeRequest(StrictModel):
    request_id: UUID
    support_revision: int = Field(ge=0)
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


class VisitRequest(StrictModel):
    choice: Literal["return", "rest"] = Field("return")
    request_id: UUID = Field(...)


class WeeklyRequest(StrictModel):
    action: Literal["summary", "MAINTAIN", "SCALE_DOWN", "CHANGE"] = Field("summary")
    request_id: UUID = Field(...)


class WeeklyResult(StrictModel):
    adjustment: Literal["MAINTAIN", "SCALE_DOWN", "CHANGE"] = Field(...)
    reason: str = Field(..., min_length=1, max_length=300)
    summary: str = Field(..., min_length=1, max_length=700)


for _name in [
    "ActivityOption",
    "AdjustmentRequest",
    "AssessmentRequest",
    "AssessmentView",
    "ChatRequest",
    "CheckinRequest",
    "CheckinView",
    "DecisionRequest",
    "DeviceIssue",
    "EventRequest",
    "ExperienceView",
    "HistoryItem",
    "IntakeRequest",
    "MessageView",
    "NotificationAck",
    "NotificationView",
    "PlanView",
    "Preferences",
    "PreferencesRequest",
    "Profile",
    "RecordDetails",
    "RecordEditRequest",
    "ReviewRequest",
    "ReviewResult",
    "ScheduleRequest",
    "SessionCreated",
    "SessionView",
    "TraceItem",
    "VisitRequest",
    "SupportResumeRequest",
    "WeeklyRequest",
    "WeeklyResult",
]:
    globals()[_name].model_rebuild()
