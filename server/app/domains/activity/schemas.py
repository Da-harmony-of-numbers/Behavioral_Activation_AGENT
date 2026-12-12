from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, model_validator

from app.core.schemas import StrictModel


class Profile(StrictModel):
    available_minutes: int = Field(10, ge=1.0, le=60.0)
    energy: Annotated[int, Field(ge=1.0, le=5.0)] | None = Field(None)
    goal: str = Field(..., min_length=1, max_length=300)
    place: str = Field("집 근처", min_length=1, max_length=80)
    values: list[Literal["relationships", "health", "space", "enjoyment", "learning", "mind"]] = (
        Field(..., min_length=1, max_length=3)
    )


class ActivityOption(StrictModel):
    burden: int = Field(..., ge=1.0, le=5.0)
    description: str = Field(..., min_length=1, max_length=300)
    duration_minutes: int = Field(..., ge=1.0, le=60.0)
    place: str = Field(..., min_length=1, max_length=80)
    rationale: str = Field(..., min_length=1, max_length=200)
    title: str = Field(..., min_length=1, max_length=80)
    value: Literal["relationships", "health", "space", "enjoyment", "learning", "mind"] = Field(...)


class ReviewResult(StrictModel):
    adjustment: Literal["MAINTAIN", "SCALE_DOWN", "CHANGE"] = Field(...)
    barrier: str = Field("", max_length=200)
    summary: str = Field(..., min_length=1, max_length=300)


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


class RecordDetails(StrictModel):
    actual_minutes: Annotated[int, Field(ge=0.0, le=1440.0)] | None = Field(None)
    barrier: str = Field("", max_length=500)
    importance: Annotated[int, Field(ge=1.0, le=5.0)] | None = Field(None)
    mood_after: Annotated[int, Field(ge=1.0, le=5.0)] | None = Field(None)
    mood_before: Annotated[int, Field(ge=1.0, le=5.0)] | None = Field(None)
    pleasure: Annotated[int, Field(ge=1.0, le=5.0)] | None = Field(None)


class HistoryItem(StrictModel):
    received_at: str | None = None
    created_at: datetime = Field(...)
    details: RecordDetails = Field(default_factory=lambda: RecordDetails())
    event_id: str = Field(...)
    outcome: Literal["COMPLETED", "PARTIAL", "NOT_COMPLETED", "PAUSED"] = Field(...)
    plan_id: str = Field(...)
    plan_version: int = Field(...)
    source: str = Field(...)
    title: str = Field(...)


class TraceItem(StrictModel):
    created_at: datetime = Field(...)
    detail: str = Field(...)
    node: str = Field(...)


class WeeklyResult(StrictModel):
    adjustment: Literal["MAINTAIN", "SCALE_DOWN", "CHANGE"] = Field(...)
    reason: str = Field(..., min_length=1, max_length=300)
    summary: str = Field(..., min_length=1, max_length=700)


class EventRequest(StrictModel):
    event_id: UUID = Field(...)
    kind: Literal["complete", "pet", "skip", "help"] = Field(...)
    occurred_at: datetime | None = Field(None)
    plan_id: UUID | None = Field(None)
    plan_version: Annotated[int, Field(ge=1.0)] | None = Field(None)
    source: Literal["app"] = Field("app")


class RecordEditRequest(StrictModel):
    details: RecordDetails = Field(default_factory=lambda: RecordDetails())
    event_id: UUID = Field(...)
    outcome: Literal["COMPLETED", "PARTIAL", "NOT_COMPLETED", "PAUSED"] = Field(...)
    request_id: UUID = Field(...)


class IntakeRequest(StrictModel):
    profile: Profile = Field(...)
    request_id: UUID = Field(...)


class DailyRequest(StrictModel):
    request_id: UUID
    action: Literal["show", "next"] = "show"


class DecisionRequest(StrictModel):
    adjustment: Literal["MAINTAIN", "SCALE_DOWN", "CHANGE"] = Field("SCALE_DOWN")
    alternative_index: Annotated[int, Field(ge=0.0, le=1.0)] | None = Field(None)
    decision: Literal["approve", "revise", "cancel"] = Field(...)
    note: str = Field("", max_length=500)
    plan_id: UUID = Field(...)
    plan_version: int = Field(..., ge=1.0)
    request_id: UUID = Field(...)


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


class ReviewRequest(StrictModel):
    create_next_plan: bool = Field(False)
    experience: str = Field("", max_length=1000)
    plan_id: UUID = Field(...)
    plan_version: int = Field(..., ge=1.0)
    request_id: UUID = Field(...)


class ChatRequest(StrictModel):
    message: str = Field(..., min_length=1, max_length=2000)
    request_id: UUID = Field(...)


class VisitRequest(StrictModel):
    choice: Literal["return", "rest"] = Field("return")
    request_id: UUID = Field(...)


class WeeklyRequest(StrictModel):
    action: Literal["summary", "MAINTAIN", "SCALE_DOWN", "CHANGE"] = Field("summary")
    request_id: UUID = Field(...)
