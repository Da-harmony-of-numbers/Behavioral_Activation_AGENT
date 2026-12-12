"""Structured inputs and outputs of the model calls. They aren't part of the HTTP contract."""

from typing import Literal

from pydantic import ConfigDict, Field, model_validator

from app.core.schemas import Model
from app.domains.planning.schemas import Goal, Task, Window
from app.domains.workflow.schemas import Topic


class Insight(Model):
    summary: str = Field(min_length=1, max_length=1200)


Barrier = Literal["time", "forgot", "energy", "too_big", "interest", "unwell", "other"]
Adjustment = Literal["shrink", "reschedule", "swap", "rest"]


class BarrierReview(Model):
    """What the agent heard about a missed practice and the one adjustment it suggests."""

    summary: str = Field(min_length=1, max_length=400)
    barrier: Barrier
    suggestion: Adjustment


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
