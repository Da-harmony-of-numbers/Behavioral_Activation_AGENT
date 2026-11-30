import json
from datetime import UTC, datetime

from app.domains.activity.service import ActivityService
from app.domains.notification.service import NotificationService
from app.domains.planning.service import PlanningService
from app.domains.practice.service import PracticeService
from app.domains.session.onboarding import onboarding_step
from app.domains.session.schemas import Preferences
from app.domains.session.service import SessionService
from app.domains.wellbeing.service import WellbeingService
from app.domains.workflow.service import WorkflowService
from app.domains.world.service import WorldService

from .schemas import ExperienceView, SessionView

# Retain the published session-mode enum without selecting an LLM provider.
MODE = "demo"


class WorkspaceService:
    """Builds the app state from the domain services. It never changes anything."""

    def __init__(
        self,
        sessions: SessionService,
        activity: ActivityService,
        wellbeing: WellbeingService,
        notifications: NotificationService,
        planning: PlanningService,
        practice: PracticeService,
        world: WorldService,
        workflow: WorkflowService,
    ):
        self.sessions = sessions
        self.activity = activity
        self.wellbeing = wellbeing
        self.notifications = notifications
        self.planning = planning
        self.practice = practice
        self.world = world
        self.workflow = workflow

    def session_view(self, sid: str) -> dict:
        """The app.db part of the state. Request journals store it with each response."""
        session = self.sessions.get(sid)
        return SessionView(
            state_revision=session["state_revision"],
            session_id=sid,
            mode=MODE,
            profile=json.loads(session["profile_json"]) if session["profile_json"] else None,
            support_hold=bool(session["support_hold"]),
            support_reason=session["support_reason"],
            message=session["message"],
            experience=self._experience(sid, session),
            **self.activity.overview(sid, session),
        ).model_dump(mode="json")

    async def state(self, sid: str) -> dict:
        result = self.session_view(sid)
        session = self.sessions.get(sid)
        run, request = await self.workflow.current_run(sid)
        plans = self.planning.confirmed_plans(sid)
        completions = self.practice.completions(sid)
        habit = self.planning.habit(sid)
        ready = self.wellbeing.is_ready(sid)
        result["goal_workspace"] = {
            "run": run,
            "readiness_complete": ready,
            "onboarding_step": onboarding_step(
                self.sessions.settings(sid), ready=ready, approved=bool(plans)
            ),
            "next_step": None
            if session["support_hold"]
            else self.practice.next_step(plans, completions),
            "habit": {k: habit[k] for k in ("id", "title", "minutes")} if habit else None,
            "request": request,
            "plans": plans,
            "busy_windows": self.planning.external_events(sid),
            "rewards": self.practice.history(sid),
            **self.world.overview(sid),
            "completions": completions,
            "support_epoch": session["epoch"],
            "provider": self.workflow.provider,
        }
        return result

    def _experience(self, sid, session):
        preferences = self.sessions.preferences(sid)
        assessments = self.wellbeing.assessments(sid)
        last_seen = datetime.fromisoformat(preferences["last_seen"])
        return ExperienceView(
            settings=Preferences.model_validate_json(preferences["settings_json"]),
            checkins=self.wellbeing.checkins(sid),
            assessments=assessments,
            conversations=self.workflow.messages(sid),
            notifications=[] if session["support_hold"] else self.notifications.pending(sid),
            weekly=json.loads(session["weekly_json"]) if session["weekly_json"] else None,
            resting=bool(preferences["resting"]),
            barrier_plan_id=preferences["barrier_plan_id"],
            days_away=max(0, (datetime.now(UTC) - last_seen).days),
            skip_count=self.activity.skip_count(sid),
            phq9_due=self.wellbeing.screening_due(assessments),
        )
