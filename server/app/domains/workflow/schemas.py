from datetime import date
from itertools import pairwise
from typing import Any, Literal

from pydantic import AwareDatetime, ConfigDict, Field, model_validator

from app.core.schemas import Model, StrictModel
from app.domains.planning.schemas import Goal, GoalPlan, LifeArea, Task, Window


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
    # A HABIT_REVIEW of a practice that didn't happen asks what got in the way.
    outcome: Literal["done", "missed"] | None = Field(default=None, exclude_if=lambda v: v is None)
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


class Topic(Model):
    id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=160)
    minutes: int = Field(ge=1, le=60)


class Decision(Model):
    action: Literal[
        "approve",
        "revise",
        "cancel",
        "select",
        "defer",
        "update",
        "replan",
        "reply",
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


class GoalResumeRequest(Model):
    request_id: str = Field(min_length=1, max_length=100)
    thread_id: str
    interrupt_id: str
    decision: Decision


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


class MessageView(StrictModel):
    content: str = Field(...)
    created_at: str = Field(...)
    id: str = Field(...)
    role: str = Field(...)
