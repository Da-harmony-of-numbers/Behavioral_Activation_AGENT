from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import Field

from app.core.schemas import StrictModel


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


class AssessmentRequest(StrictModel):
    answers: list[Annotated[int, Field(ge=0, le=3)]] = Field(..., min_length=9, max_length=9)
    request_id: UUID = Field(...)


class AssessmentView(StrictModel):
    created_at: str = Field(...)
    id: str = Field(...)
    item9: int = Field(...)
    total: int = Field(...)
