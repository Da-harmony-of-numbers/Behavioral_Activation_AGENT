"""Transport contracts for the goal workflow; the common session remains the envelope."""

from datetime import datetime
from typing import Literal

from pydantic import Field, model_validator

from goal_workflow.models import (
    Decision,
    GoalRequest,
    Model,
    PracticeAction,
    SceneFacts,
    Task,
    Topic,
    Window,
)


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


class GoalInterrupt(Model):
    interrupt_id: str
    kind: Literal["topic_choice", "first_action", "conditions", "plan_approval", "review"]
    actions: list[str]
    proposal: PracticeAction | None = None
    scene: str | None = None
    scene_facts: SceneFacts | None = None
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


class PlazaWorld(Model):
    place: Literal["tram_plaza"]
    voyage: int
    legacy_stage: int
    practice_days: int
    stage: Literal[0, 1, 2, 3]
    cat_found_on: str | None
    change_id: str


class EarthWeek(Model):
    start: str
    done: int
    agreed: int


class CarryAction(Model):
    plan_id: str
    title: str


class EarthArchive(Model):
    number: int
    stage: int
    practice_days: int


class EarthWorld(Model):
    policy_version: int
    completed_tasks: int
    required_tasks: int | None
    departure_ready: bool
    number: int
    stage: int = Field(ge=0, le=5)
    practice_days: int
    repeat_days: int
    companion_day: str | None
    journey_day: int
    week: EarthWeek
    week_end: str
    last_week: EarthWeek | None
    qualifying_week: EarthWeek | None
    choices: list[CarryAction]
    linked_tasks: list[str]
    legacy_available: bool
    carried_title: str | None
    archives: list[EarthArchive]


class EarthRequest(Model):
    request_id: str = Field(min_length=1, max_length=100)
    action: Literal["begin", "depart", "link"]
    task_id: str | None = None
    world: int = Field(ge=0)
    plan_id: str | None = None


class NextStep(Model):
    plan_id: str
    step: ScheduledStep


class GoalWorkspace(Model):
    readiness_complete: bool | None = None
    next_step: NextStep | None = None
    earth: EarthWorld | None = None
    world: PlazaWorld | None = None
    habit: Topic | None = None
    run: GoalRun | None = None
    request: GoalRequest | None = None
    plans: list[GoalPlan] = Field(default_factory=list)
    completions: list[GoalCompletion] = Field(default_factory=list)
    busy_windows: list[Window] = Field(default_factory=list)
    rewards: list[GoalReward] = Field(default_factory=list)
    support_epoch: int = 0
    provider: str = "demo"
