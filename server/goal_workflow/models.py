from __future__ import annotations

from datetime import date, datetime
from itertools import pairwise
from typing import Any, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator, model_validator


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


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


LifeArea = Literal[
    "RELATIONSHIPS", "EDUCATION_CAREER", "RECREATION", "MIND_BODY_SPIRIT", "DAILY_RESPONSIBILITIES"
]


class HabitEntry(Model):
    model_config = ConfigDict(str_strip_whitespace=True)
    area: LifeArea
    value: str = Field(min_length=1, max_length=240)
    scene: str = Field(default="", max_length=500)
    mode: Literal["suggest", "direct"]
    goal: str = Field(default="", max_length=160)
    action: str = Field(default="", max_length=160)
    cue: str = Field(default="", max_length=160)

    start_at: AwareDatetime | None = Field(default=None, exclude_if=lambda v: v is None)

    @model_validator(mode="after")
    def direct_input(self):
        if self.mode == "direct" and not (self.goal or self.action):
            raise ValueError("Enter a goal or an action")
        return self


class PracticeAction(Model):
    model_config = ConfigDict(str_strip_whitespace=True)
    goal: str = Field(min_length=1, max_length=160)
    action: str = Field(min_length=1, max_length=160)
    cue: str = Field(default="", max_length=160)
    minutes: int = Field(default=5, ge=1, le=60)


class SceneFacts(Model):
    routine: str = ""
    meaningful: str = ""
    barrier: str = ""


class GoalProfile(Model):
    values: list[str] = Field(default_factory=list, max_length=10)
    preferences: list[str] = Field(default_factory=list, max_length=20)
    routines: list[str] = Field(default_factory=list, max_length=20)


class GoalRequest(Model):
    request_id: str = Field(min_length=1, max_length=100)
    intent: Literal[
        "PLAN",
        "REVIEW",
        "CHAT",
        "SUPPORT",
        "HABIT",
        "HABIT_CHECK",
        "HABIT_SETUP",
        "HABIT_CHAT",
        "HABIT_REVIEW",
    ] = "HABIT"
    message: str = Field(default="", max_length=2000)
    profile: GoalProfile = Field(default_factory=GoalProfile)
    goals: list[Goal] = Field(default_factory=list, max_length=30)
    tasks: list[Task] = Field(default_factory=list, max_length=10)
    windows: list[Window] = Field(default_factory=list, max_length=20)
    mode: Literal["general", "rush"] = "general"
    local_day: date | None = Field(default=None, exclude_if=lambda v: v is None)
    energy: Literal["low", "regular"] | None = Field(default=None, exclude_if=lambda v: v is None)
    focus_task_id: str | None = Field(default=None, exclude_if=lambda v: v is None)
    habit_entry: HabitEntry | None = Field(default=None, exclude_if=lambda v: v is None)
    calendar_known: bool = True
    replaces_plan_id: str | None = None

    @model_validator(mode="after")
    def references(self):
        goals = {g.id: g for g in self.goals}
        tasks = {t.id: t for t in self.tasks}
        if self.focus_task_id and self.focus_task_id not in tasks:
            raise ValueError("Selected task is not in the request")
        if len(goals) != len(self.goals) or len(tasks) != len(self.tasks):
            raise ValueError("Duplicate goal or task ID")
        rank = {"monthly": 0, "weekly": 1, "daily": 2}
        for g in self.goals:
            if g.parent_id and (
                g.parent_id not in goals or rank[goals[g.parent_id].period] >= rank[g.period]
            ):
                raise ValueError("Goal parent must be a higher-level goal")
        for t in self.tasks:
            if t.goal_id and t.goal_id not in goals:
                raise ValueError("Unknown goal")
            if any(d not in tasks or d == t.id for d in t.depends_on):
                raise ValueError("Unknown or self-referencing task dependency")
        seen = set()
        while len(seen) < len(tasks):
            ready = {k for k, v in tasks.items() if k not in seen and set(v.depends_on) <= seen}
            if not ready:
                raise ValueError("Task dependency cycle")
            seen |= ready
        windows = sorted(self.windows, key=lambda w: w.start)
        if any(a.end > b.start for a, b in pairwise(windows)):
            raise ValueError("Availability windows overlap")
        return self


class Insight(Model):
    summary: str = Field(min_length=1, max_length=1200)


class Topic(Model):
    id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=160)
    minutes: int = Field(ge=1, le=60)


class Topics(Model):
    items: list[Topic] = Field(min_length=1, max_length=3)

    @model_validator(mode="after")
    def unique(self):
        if len({t.id for t in self.items}) != len(self.items):
            raise ValueError("Duplicate topic IDs")
        return self


class Step(Model):
    id: str = Field(min_length=1, max_length=80)
    task_id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=200)
    minutes: int = Field(ge=1, le=60)


class Proposal(Model):
    steps: list[Step] = Field(min_length=1, max_length=40)


class ActionStep(Step):
    model_config = ConfigDict(str_strip_whitespace=True)
    completion_criteria: str = Field(min_length=1, max_length=240)
    friction_score: int = Field(ge=1, le=5)


class StepBuilderOutput(Model):
    steps: list[ActionStep] = Field(min_length=1, max_length=40)


class StepBuilderInput(Model):
    values: list[str]
    goals: list[Goal]
    tasks: list[Task]
    windows: list[Window]
    mode: Literal["general", "rush"]
    energy: Literal["low", "regular"] | None
    scope: Literal["full", "first_action"]
    trigger_mode: Literal["initial", "downscale"]
    first_minutes_limit: int = Field(ge=1, le=5)
    completed_occurrences: dict[str, int]
    source_step: ActionStep | None = None
    barrier_note: str | None = Field(default=None, max_length=500)


class Decision(Model):
    action: Literal[
        "approve",
        "revise",
        "cancel",
        "select",
        "defer",
        "update",
        "replan",
        "record",
        "rest",
        "reschedule",
        "shrink",
        "detail",
        "first_step",
        "minimum",
        "shrink_step",
        "continue_safe",
        "support",
        "urgent_help",
    ]
    draft_id: str | None = None
    version: int | None = Field(default=None, ge=1)
    topic_id: str | None = None
    changes: dict[str, Any] = Field(default_factory=dict)
