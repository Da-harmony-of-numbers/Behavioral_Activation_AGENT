from datetime import datetime
from typing import Literal

from pydantic import Field, field_validator, model_validator

from app.core.schemas import Model

LifeArea = Literal[
    "RELATIONSHIPS", "EDUCATION_CAREER", "RECREATION", "MIND_BODY_SPIRIT", "DAILY_RESPONSIBILITIES"
]


class Window(Model):
    start: datetime
    end: datetime

    @field_validator("start", "end")
    @classmethod
    def aware(cls, value):
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Time must include a timezone")
        return value

    @model_validator(mode="after")
    def order(self):
        if self.start >= self.end:
            raise ValueError("Window end must follow start")
        return self


class Goal(Model):
    id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=160)
    period: Literal["monthly", "weekly", "daily"]
    parent_id: str | None = None


class Task(Model):
    id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=160)
    goal_id: str | None = None
    occurrence: str = Field(default="once", min_length=1, max_length=80)
    minutes: int = Field(ge=1, le=480)
    importance: int = Field(default=3, ge=1, le=5)
    deadline: datetime | None = None
    depends_on: list[str] = Field(default_factory=list, max_length=10)

    @field_validator("deadline")
    @classmethod
    def aware(cls, value):
        if value is not None and (value.tzinfo is None or value.utcoffset() is None):
            raise ValueError("Deadline must include a timezone")
        return value


class ScheduledStep(Model):
    id: str
    task_id: str
    title: str
    minutes: int
    start: str | None
    end: str | None
    points: int
    completion_criteria: str | None = None
    friction_score: int | None = None
    is_mva: bool | None = None


class GoalPlan(Model):
    id: str
    version: int
    steps: list[ScheduledStep]
    scope: Literal["full", "first_action"] | None = None
    tasks: list[Task]
    calendar_revision: int
    replaces_plan_id: str | None = None
    retired_at: str | None = None
    focus_task_id: str | None = None
    value_practice: bool | None = None
    repeat_of: str | None = None
    habit_id: str | None = None
    mission_day: str | None = None
    rationale: str | None = None
    cue: str | None = None


class GoalCalendarRequest(Model):
    request_id: str = Field(min_length=1, max_length=100)
    event_id: str = Field(min_length=1, max_length=100)
    window: Window
