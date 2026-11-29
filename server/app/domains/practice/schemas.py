from datetime import datetime
from typing import Literal

from pydantic import Field, model_validator

from app.core.schemas import Model
from app.domains.planning.schemas import ScheduledStep


class GoalCompletionRequest(Model):
    event_id: str = Field(min_length=1, max_length=100)
    plan_id: str
    version: int = Field(ge=1)
    step_id: str
    occurred_at: datetime
    source: Literal["app"] = "app"


class GoalExperienceRequest(Model):
    request_id: str = Field(min_length=1, max_length=100)
    plan_id: str
    version: int = Field(ge=1)
    step_id: str
    phase: Literal["before", "after"]
    mood: int | None = Field(default=None, ge=1, le=5)
    energy: int | None = Field(default=None, ge=1, le=5)
    pleasure: int | None = Field(default=None, ge=1, le=5)
    mastery: int | None = Field(default=None, ge=1, le=5)

    @model_validator(mode="after")
    def validate_scores(self):
        if all(value is None for value in (self.mood, self.energy, self.pleasure, self.mastery)):
            raise ValueError("Select at least one score")
        if self.phase == "before" and (self.pleasure or self.mastery):
            raise ValueError("Pleasure and mastery are recorded after completion")
        return self


class GoalCompletion(Model):
    plan: str
    step: str
    occurred_at: str


class GoalReward(Model):
    task: str
    occurrence: str
    earned: int
    completed: int
    cosmetic: str | None


class NextStep(Model):
    plan_id: str
    step: ScheduledStep
