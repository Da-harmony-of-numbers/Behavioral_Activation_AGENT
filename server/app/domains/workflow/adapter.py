from collections.abc import Callable

from app.core.errors import Conflict
from app.domains.planning.schemas import Window
from app.domains.planning.service import PlanningService
from app.domains.practice.service import PracticeService
from app.domains.support.service import SupportService
from app.domains.wellbeing.service import WellbeingService

from .threads import ThreadService


class ServiceGoalRecords:
    """Implements the GoalRecords port with the domain services. Rules belong in the services."""

    def __init__(
        self,
        threads: ThreadService,
        support: SupportService,
        wellbeing: WellbeingService,
        planning: PlanningService,
        practice: PracticeService,
        recent: Callable[[str], list[dict]] = lambda user: [],
    ):
        self.threads = threads
        self.support = support
        self.wellbeing = wellbeing
        self.planning = planning
        self.practice = practice
        self.recent = recent

    def claim(self, user: str, thread: str, request: dict) -> bool:
        return self.threads.claim(user, thread, request)

    def own(self, user: str, thread: str) -> None:
        self.threads.own(user, thread)

    def cache(self, key: str, value: dict | None = None) -> dict | None:
        return self.threads.cache(key, value)

    def supported(self, user: str) -> bool:
        return self.support.on_hold(user)

    def enter_support(self, user: str) -> None:
        self.support.enter_from_goal(user)

    def readiness_status(self, user: str) -> str:
        return self.wellbeing.readiness_status(user)

    def confirm_readiness(self, user: str, status: str) -> bool:
        return self.wellbeing.confirm_readiness(user, status)

    def habit(self, user: str) -> dict | None:
        return self.planning.habit(user)

    def save_habit(self, user: str, habit: dict, previous_id: str | None) -> bool:
        return self.planning.save_habit(user, habit, previous_id)

    def daily_plan(self, user: str, day: str) -> dict | None:
        return self.planning.daily_plan(user, day)

    def revision(self, user: str) -> int:
        return self.planning.revision(user)

    def busy(self, user: str, ignore_plan: str | None = None) -> list[Window]:
        return self.planning.busy(user, ignore_plan)

    def calendar_snapshot(
        self, user: str, ignore_plan: str | None = None
    ) -> tuple[int, list[Window]]:
        return self.planning.calendar_snapshot(user, ignore_plan)

    def draft(self, user: str, thread: str, version: int, body: dict) -> dict:
        return self.planning.draft(user, thread, version, body)

    def commit(self, user: str, thread: str, draft: dict) -> dict:
        # A support hold or an expired thread blocks an approval that's already in progress.
        if self.support.on_hold(user):
            raise Conflict("SUPPORT_HOLD")
        self.threads.own(user, thread)
        return self.planning.commit(user, thread, draft)

    def recent_messages(self, user: str) -> list[dict]:
        return self.recent(user)

    def done(self, user: str, task: dict) -> bool:
        return self.practice.done(user, task)

    def completed_counts(self, user: str, task_ids: list[str]) -> dict[str, int]:
        return self.practice.completed_counts(user, task_ids)

    def habit_history(self, user: str, habit_id: str) -> list[dict]:
        return self.practice.habit_history(user, habit_id)

    def record_review(
        self,
        user: str,
        thread: str,
        experience: str,
        result: dict,
        action: str,
        *,
        habit: str | None = None,
        day: str | None = None,
    ) -> None:
        self.practice.record_review(user, thread, experience, result, action, habit=habit, day=day)
