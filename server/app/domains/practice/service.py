import json
import secrets
from datetime import UTC, datetime, timedelta
from sqlite3 import Connection

from app.core.database.goals_db import GoalsDatabase
from app.core.errors import Conflict
from app.core.helpers import encode
from app.core.idempotency.goal_requests import GoalReceipt
from app.domains.notification.outbox import Outbox
from app.domains.planning.service import PlanningService
from app.domains.support.service import SupportService
from app.domains.world.earth import Earth
from app.domains.world.plaza import Plaza

from .repository import PracticeRepository

SCORES = ("mood", "energy", "mastery", "pleasure")


class PracticeService:
    """Step completions, rewards, experiences and reviews of approved plans."""

    def __init__(
        self,
        goals: GoalsDatabase,
        repository: PracticeRepository,
        planning: PlanningService,
        support: SupportService,
        plaza: Plaza,
        earth: Earth,
        outbox: Outbox,
    ):
        self.goals = goals
        self.repository = repository
        self.planning = planning
        self.support = support
        self.plaza = plaza
        self.earth = earth
        self.outbox = outbox

    # Completion

    async def complete_step(self, sid: str, payload: dict, receipt: GoalReceipt):
        result = self.complete(
            sid,
            payload["event_id"],
            payload["plan_id"],
            payload["version"],
            payload["step_id"],
            payload["occurred_at"],
        )
        # Idempotent host effects are recoverable even if a response was lost after commit.
        plan = json.loads(self.planning.plan(sid, payload["plan_id"])["body"])
        occurred = datetime.fromisoformat(payload["occurred_at"])
        recent = occurred > datetime.now(UTC) - timedelta(minutes=5)
        if not plan.get("habit_id") and result["status"] == "COMPLETED" and recent:
            self.outbox.send(
                sid, "goal:" + payload["event_id"], "COMPLETION_FEEDBACK", {"pet": "recorded"}
            )

    def complete(
        self,
        user: str,
        event_id: str,
        plan_id: str,
        version: int,
        step_id: str,
        occurred_at: str,
    ) -> dict:
        """Record a step, its world progress, reward and receipt in one transaction."""
        when = datetime.fromisoformat(occurred_at)
        if (
            when.tzinfo is None
            or when.utcoffset() is None
            or when > datetime.now(UTC) + timedelta(minutes=5)
        ):
            raise Conflict("INVALID_EVENT_TIME")
        fingerprint = encode([plan_id, version, step_id, occurred_at])
        with self.goals.tx() as db:
            receipt = self.repository.receipt(db, user, event_id)
            if receipt:
                if receipt["fingerprint"] != fingerprint:
                    raise Conflict("EVENT_ID_CONFLICT")
                return {**json.loads(receipt["result"]), "replayed": True}
            draft = self._approved_draft(db, user, plan_id, version, when)
            step = next((s for s in draft["steps"] if s["id"] == step_id), None)
            if not step:
                raise Conflict("UNKNOWN_STEP")
            completed = self.repository.completed_steps(db, user, plan_id)
            duplicate = step_id in completed
            points, cosmetic = 0, None
            if not duplicate:
                self._check_prerequisites(db, user, draft, step, completed)
                self.repository.add_completion(db, user, plan_id, step_id, occurred_at)
                completed.add(step_id)
                self.plaza.record_practice_day(db, user, draft, completed)
                self.earth.complete(db, user, draft, completed)
                points, cosmetic = self._reward(db, user, draft, step, completed)
            result = {
                "status": "DUPLICATE" if duplicate else "COMPLETED",
                "step_id": step_id,
                "points_awarded": points,
                "replayed": False,
                "cosmetic": cosmetic,
            }
            self.repository.add_receipt(db, user, event_id, fingerprint, result)
            return result

    def completions(self, user: str) -> list[dict]:
        return self.repository.completions(self.goals.connection, user)

    def completed_steps(self, db: Connection, user: str, plan_id: str | None) -> set[str]:
        return self.repository.completed_steps(db, user, plan_id)

    def next_step(self, plans: list[dict], completions: list[dict]) -> dict | None:
        """The first step left in the plan practised most recently, unless it has been retired."""
        if not completions:
            return None
        plan_id = completions[0]["plan"]
        plan = next((p for p in plans if p["id"] == plan_id and not p["retired_at"]), None)
        if not plan:
            return None
        finished = {c["step"] for c in completions if c["plan"] == plan_id}
        step = next((s for s in plan["steps"] if s["id"] not in finished), None)
        return {"plan_id": plan_id, "step": step} if step else None

    # Rewards

    def history(self, user: str) -> list[dict]:
        return self.repository.rewards(self.goals.connection, user)

    def completed_counts(self, user: str, task_ids: list[str]) -> dict[str, int]:
        if not task_ids:
            return {}
        return self.repository.completed_counts(self.goals.connection, user, task_ids)

    def done(self, user: str, task: dict) -> bool:
        return self._done(self.goals.connection, user, task)

    # Experiences and reviews

    async def record_experience(self, sid: str, payload: dict, receipt: GoalReceipt):
        plan_id, step_id, phase = payload["plan_id"], payload["step_id"], payload["phase"]
        with self.goals.tx() as db:
            plan = self.planning.load_plan(db, sid, plan_id)
            if plan["status"] != "CONFIRMED" or plan["version"] != payload["version"]:
                raise Conflict("APPROVAL_REQUIRED")
            draft = json.loads(plan["body"])
            if not draft.get("habit_id") or step_id not in {s["id"] for s in draft["steps"]}:
                raise Conflict("UNKNOWN_STEP")
            scores = {k: payload[k] for k in SCORES if payload[k] is not None}
            if self.repository.experience(db, sid, plan_id, step_id, phase) == scores:
                return
            completed = step_id in self.repository.completed_steps(db, sid, plan_id)
            if (phase == "after") != completed:
                raise Conflict("EXPERIENCE_PHASE_MISMATCH")
            self.repository.save_experience(db, sid, plan_id, step_id, phase, scores)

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
    ):
        with self.goals.tx() as db:
            self.repository.add_review(db, user, thread, experience, result, action)
            if habit:
                self.repository.add_habit_review(db, user, thread, habit, day)

    def habit_history(self, user: str, habit_id: str) -> list[dict]:
        days = {}
        for row in self.repository.habit_days(self.goals.connection, user, habit_id):
            entry = days.setdefault(
                row["day"], {"day": row["day"], "reported_complete": bool(row["occurred_at"])}
            )
            if row["phase"]:
                entry[row["phase"]] = json.loads(row["body"])
        for entry in days.values():
            before = entry.get("before", {}).get("mood")
            after = entry.get("after", {}).get("mood")
            if before is not None and after is not None:
                entry["mood_change"] = after - before
        for row in self.repository.habit_reflections(self.goals.connection, user, habit_id):
            entry = days.setdefault(row["day"], {"day": row["day"]})
            entry.setdefault("reflections", []).append(row["experience"])
        return sorted(days.values(), key=lambda d: d["day"], reverse=True)[:14]

    def erase(self, db: Connection, user: str):
        self.repository.erase(db, user)

    def _approved_draft(self, db, user, plan_id, version, when):
        plan = self.planning.load_plan(db, user, plan_id)
        if self.support.on_hold(user):
            raise Conflict("SUPPORT_HOLD")
        if (
            plan["status"] != "CONFIRMED"
            or plan["version"] != version
            or when < datetime.fromisoformat(plan["approved_at"])
            or (plan["retired_at"] and when > datetime.fromisoformat(plan["retired_at"]))
        ):
            raise Conflict("APPROVAL_REQUIRED")
        return json.loads(plan["body"])

    def _check_prerequisites(self, db, user, draft, step, completed):
        same_task = [s["id"] for s in draft["steps"] if s["task_id"] == step["task_id"]]
        preceding = same_task[: same_task.index(step["id"])]
        task = next(t for t in draft["tasks"] if t["id"] == step["task_id"])
        required = [t for t in draft["tasks"] if t["id"] in task["depends_on"]]
        if not set(preceding) <= completed or any(not self._done(db, user, t) for t in required):
            raise Conflict("PREREQUISITE_INCOMPLETE")

    def _reward(self, db, user, draft, step, completed):
        """Add points up to 80 for the steps, or 100 once the whole task is done."""
        task = next(t for t in draft["tasks"] if t["id"] == step["task_id"])
        self.repository.ensure_reward(db, user, task)
        reward = self.repository.reward(db, user, task)
        all_done = draft.get("scope") != "first_action" and all(
            s["id"] in completed for s in draft["steps"] if s["task_id"] == task["id"]
        )
        ceiling = 100 if all_done else 80
        points = step["points"] + (20 if all_done else 0)
        points = max(0, min(ceiling - reward["earned"], points))
        cosmetic = None
        if all_done:
            cosmetic = reward["cosmetic"] or secrets.choice(
                ["artifact_a", "artifact_b", "artifact_c"]
            )
        self.repository.add_points(db, user, task, points, all_done, cosmetic)
        return points, cosmetic

    def _done(self, db, user, task):
        reward = self.repository.reward(db, user, task)
        return bool(reward and reward["completed"])
