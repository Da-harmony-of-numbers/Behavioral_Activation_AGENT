from app.core.database.goals_db import GoalsDatabase
from app.core.errors import Conflict
from app.core.idempotency.applied import AppliedOperations
from app.core.idempotency.goal_requests import GoalReceipt
from app.domains.planning.service import PlanningService
from app.domains.session.service import SessionService
from app.domains.wellbeing.service import WellbeingService
from app.domains.workflow.threads import ThreadService

from .repository import SupportRepository
from .safety import CLINICAL_SUPPORT


class SupportReturn:
    """Ends a support hold. A clinical hold needs a recorded review of the same episode."""

    def __init__(
        self,
        goals: GoalsDatabase,
        repository: SupportRepository,
        operations: AppliedOperations,
        sessions: SessionService,
        planning: PlanningService,
        wellbeing: WellbeingService,
        threads: ThreadService,
    ):
        self.goals = goals
        self.repository = repository
        self.operations = operations
        self.sessions = sessions
        self.planning = planning
        self.wellbeing = wellbeing
        self.threads = threads

    def applied(self, sid: str, request_id: str) -> bool:
        return self.operations.applied(sid, self._key(request_id))

    async def apply(self, sid: str, payload: dict, receipt: GoalReceipt):
        session = self.sessions.get(sid)
        if payload["support_epoch"] != session["epoch"]:
            raise Conflict("STALE_SUPPORT_STATE")
        if session["support_hold"] and session["support_reason"] in CLINICAL_SUPPORT:
            self._use_review(sid, session)

        # Support epoch invalidates pre-support runs. A return always starts fresh.
        def release(db):
            self.sessions.release(db, sid, "현재 여건에서 다시 시작해 볼까요?")

        self.operations.apply(sid, self._key(payload["request_id"]), {"returned": True}, release)
        self.planning.resume(sid)
        self.threads.forget_current(sid)

    def _key(self, request_id):
        return "goal-return:" + request_id

    def _use_review(self, sid, session):
        epoch = session["epoch"]
        with self.goals.tx() as db:
            if not self.repository.has_review(db, sid, epoch, session["context_revision"]):
                raise Conflict("FOLLOW_UP_REQUIRED")
            # Ask about current safety again after the return.
            self.wellbeing.clear_readiness(db, sid)
            self.repository.mark_returned(db, sid, epoch)
