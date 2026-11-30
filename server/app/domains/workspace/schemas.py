from typing import Literal

from pydantic import Field

from app.core.schemas import Model, StrictModel
from app.domains.activity.schemas import HistoryItem, PlanView, Profile, TraceItem, WeeklyResult
from app.domains.notification.schemas import NotificationView
from app.domains.planning.schemas import GoalPlan, Window
from app.domains.practice.schemas import GoalCompletion, GoalReward, NextStep
from app.domains.session.schemas import OnboardingStep, Preferences
from app.domains.wellbeing.schemas import AssessmentView, CheckinView
from app.domains.workflow.schemas import GoalRequest, GoalRun, MessageView, Topic
from app.domains.world.schemas import EarthWorld, PlazaWorld


class OperationReceipt(StrictModel):
    request_id: str
    status: Literal["APPLIED", "DUPLICATE", "NEEDS_CONFIRMATION", "HELD"]
    replayed: bool = False


class ExperienceView(StrictModel):
    assessments: list[AssessmentView] = Field(default_factory=list)
    barrier_plan_id: str | None = Field(None)
    checkins: list[CheckinView] = Field(default_factory=list)
    conversations: list[MessageView] = Field(default_factory=list)
    days_away: int = Field(0)
    notifications: list[NotificationView] = Field(default_factory=list)
    phq9_due: bool = Field(True)
    resting: bool = Field(False)
    settings: Preferences = Field(default_factory=lambda: Preferences())
    skip_count: int = Field(0)
    weekly: WeeklyResult | None = Field(None)


class GoalWorkspace(Model):
    readiness_complete: bool | None = None
    onboarding_step: OnboardingStep | None = None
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


class SessionView(StrictModel):
    goal_workspace: GoalWorkspace | None = None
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
