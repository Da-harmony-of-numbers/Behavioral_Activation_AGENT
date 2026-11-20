"""Transport contracts for the goal workflow; the common session remains the envelope."""

from datetime import datetime
from typing import Literal

from pydantic import Field

from goal_workflow.models import Decision, GoalRequest, Model, Task, Topic, Window


class GoalResumeRequest(Model):
    request_id: str = Field(min_length=1, max_length=100)
    thread_id: str
    interrupt_id: str
    decision: Decision


class GoalCompletionRequest(Model):
    event_id: str = Field(min_length=1, max_length=100)
    plan_id: str
    version: int = Field(ge=1)
    step_id: str
    occurred_at: datetime
    source: Literal["app", "simulator", "clicker"] = "app"


class GoalCalendarRequest(Model):
    request_id: str = Field(min_length=1, max_length=100)
    event_id: str = Field(min_length=1, max_length=100)
    window: Window


class SupportReturnRequest(Model):
    request_id: str = Field(min_length=1, max_length=100)
    support_epoch: int = Field(ge=0)
    message: str = Field(min_length=1, max_length=2000)


class ScheduledStep(Model):
    id: str
    task_id: str
    title: str
    minutes: int
    start: str
    end: str
    points: int


class GoalPlan(Model):
    id: str
    version: int
    steps: list[ScheduledStep]
    tasks: list[Task]
    calendar_revision: int
    replaces_plan_id: str | None = None
    retired_at: str | None = None


class GoalInterrupt(Model):
    interrupt_id: str
    kind: Literal["topic_choice", "conditions", "plan_approval", "review"]
    actions: list[str]
    topics: list[Topic] = Field(default_factory=list)
    draft: GoalPlan | None = None
    reason: str | None = None
    guidance: str | None = None
    review: dict | None = None


class GoalRun(Model):
    thread_id: str
    status: str
    interrupts: list[GoalInterrupt]
    result: dict | None = None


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


class GoalWorkspace(Model):
    run: GoalRun | None = None
    request: GoalRequest | None = None
    plans: list[GoalPlan] = Field(default_factory=list)
    completions: list[GoalCompletion] = Field(default_factory=list)
    rewards: list[GoalReward] = Field(default_factory=list)
    support_epoch: int = 0
    provider: str = "demo"
