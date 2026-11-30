"""Earth landscapes, weekly practice opportunities and explicitly chosen voyages."""

import json
from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from sqlite3 import Connection
from zoneinfo import ZoneInfo

from .plaza import practice_steps
from .repository import EarthRepository


def growth(days, repeats):
    return int(bool(days)) + sum(len(repeats) >= n for n in (1, 3, 5, 8))


def local_day(timestamp, zone):
    return datetime.fromisoformat(timestamp).astimezone(ZoneInfo(zone)).date().isoformat()


class Earth:
    """Every method joins the caller's transaction."""

    def __init__(self, repository: EarthRepository):
        self.repository = repository

    def begin(self, db: Connection, user: str, zone: str):
        self.repository.begin(db, user, zone)

    def current(self, db: Connection, user: str):
        return self.repository.current(db, user)

    def register(self, db: Connection, user: str, draft: dict, approved_at: str):
        voyage = self.current(db, user)
        if not voyage or not draft.get("value_practice") or not draft.get("mission_day"):
            return
        day = draft["mission_day"]
        approved_day = local_day(approved_at, voyage["zone"])
        if day < approved_day:
            return  # Only prospectively agreed opportunities enter the review.
        self._anchor_week(db, user, voyage, day, approved_day)
        title = draft["steps"][0]["title"]
        previous = draft.get("repeat_of")
        if not previous and voyage["carry"]:
            carried = self.repository.opportunity(db, user, voyage["carry"])
            if carried and carried["habit"] == draft["habit_id"] and carried["title"] == title:
                previous = voyage["carry"]
        self.repository.add_practice(
            db, user, draft["id"], voyage["number"], day, title, draft["habit_id"], previous
        )

    def link_task(
        self,
        db: Connection,
        user: str,
        number: int,
        plan: dict | None,
        task_id: str | None,
        value: str | None,
        completed: set[str],
        now: datetime | None = None,
    ) -> bool:
        """Link one future calendar task by consent; its constituent steps count once."""
        voyage = self.current(db, user)
        if not value or not voyage or voyage["number"] != number or not plan:
            return False
        if plan.get("value_practice"):
            return False
        task = next((t for t in plan["tasks"] if t["id"] == task_id), None)
        steps = [s for s in plan["steps"] if s["task_id"] == task_id]
        stamp = now or datetime.now(UTC)
        if not task or not steps or any(not s.get("start") for s in steps):
            return False
        if min(datetime.fromisoformat(s["start"]) for s in steps) <= stamp:
            return False
        if any(s["id"] in completed for s in steps):
            return False
        zone = ZoneInfo(voyage["zone"])
        day = (
            max(datetime.fromisoformat(s["end"] or s["start"]) for s in steps)
            .astimezone(zone)
            .date()
            .isoformat()
        )
        key = json.dumps([plan["id"], task_id], separators=(",", ":"), ensure_ascii=False)
        self.repository.add_task(
            db, user, key, number, day, task["title"], plan["id"], task_id, value
        )
        self._anchor_week(db, user, voyage, day, stamp.astimezone(zone).date().isoformat())
        return True

    def complete(self, db: Connection, user: str, draft: dict, completed: set[str]):
        times = self.repository.completion_times(db, user, draft["id"])
        for task in self.repository.open_tasks(db, user, draft["id"]):
            ids = practice_steps([s for s in draft["steps"] if s["task_id"] == task["task"]])
            if ids and ids <= completed:
                done_at = max(datetime.fromisoformat(t) for step, t in times.items() if step in ids)
                day = done_at.astimezone(ZoneInfo(task["zone"])).date().isoformat()
                self.repository.finish(db, user, task["plan"], day)
        if not practice_steps(draft["steps"]) <= completed:
            return
        practice = self.repository.open_practice(db, user, draft["id"])
        if practice:
            done_at = max(datetime.fromisoformat(t) for t in times.values())
            day = done_at.astimezone(ZoneInfo(practice["zone"])).date().isoformat()
            self.repository.finish(db, user, draft["id"], day)

    def snapshot(self, db: Connection, user: str, now: datetime | None = None) -> dict | None:
        voyage = self.current(db, user)
        if not voyage:
            return None
        today = (now or datetime.now(UTC)).astimezone(ZoneInfo(voyage["zone"])).date()
        number = voyage["number"]
        since = date.fromisoformat(voyage["anchor"]) if voyage["anchor"] else today
        week = max(0, (today - since).days // 7)
        weeks = defaultdict(lambda: [0, 0])
        days, repeats, candidates = set(), set(), {}
        linked_tasks = []
        completed_occurrences = set()
        for row in self.repository.opportunities(db, user, number):
            if (
                row["retired_at"]
                and not row["done_day"]
                and local_day(row["retired_at"], voyage["zone"]) < row["day"]
            ):
                continue
            if row["parent"]:
                linked_tasks.append(row["plan"])
            day = date.fromisoformat(row["day"])
            index = (day - since).days // 7
            weeks[index][1] += 1
            done = row["done_day"]
            if not done:
                continue
            if row["parent"]:
                tasks = json.loads(row["draft_body"])["tasks"]
                occurrence = next(
                    t.get("occurrence", "once") for t in tasks if t["id"] == row["task"]
                )
                completed_occurrences.add(("task", row["task"], occurrence))
            else:
                completed_occurrences.add(("habit", row["habit"], row["day"]))
            days.add(done)
            candidates.setdefault(row["title"], {"plan_id": row["plan"], "title": row["title"]})
            if index == (date.fromisoformat(done) - since).days // 7:
                weeks[index][0] += 1
            if row["previous_day"] and row["previous_day"] < done:
                repeats.add(done)
        eligible = self._eligible_week(number, week, weeks, since, repeats)
        start = since + timedelta(days=7 * week)
        first = self.repository.first(db, user)
        age = (today - date.fromisoformat(first["origin"])).days + 1 if first["origin"] else 0

        def review(index):
            count, total = weeks[index]
            return {
                "start": (since + timedelta(days=7 * index)).isoformat(),
                "done": count,
                "agreed": total,
            }

        carried = self.repository.opportunity(db, user, voyage["carry"])
        task_policy = voyage["policy_version"] == 2
        required = 2 * number + 1
        return {
            "number": number,
            "policy_version": voyage["policy_version"],
            "completed_tasks": len(completed_occurrences),
            "required_tasks": required if task_policy else None,
            "departure_ready": len(completed_occurrences) >= required
            if task_policy
            else eligible is not None,
            "stage": growth(days, repeats),
            "practice_days": len(days),
            "repeat_days": len(repeats),
            "companion_day": min(repeats, default=None),
            "journey_day": max(0, age),
            "week": review(week),
            "week_end": (start + timedelta(days=6)).isoformat(),
            "last_week": review(week - 1) if week else None,
            "qualifying_week": review(eligible) if eligible is not None else None,
            "choices": list(candidates.values()),
            "linked_tasks": linked_tasks,
            "legacy_available": bool(first["legacy"]),
            "carried_title": carried["title"] if carried else None,
            "archives": self._archives(db, user, number),
        }

    def depart(
        self,
        db: Connection,
        user: str,
        number: int,
        plan_id: str | None,
        now: datetime | None = None,
    ) -> bool:
        state = self.snapshot(db, user, now)
        if not state or state["number"] != number or not state["departure_ready"]:
            return False
        if not self.repository.is_finished(db, user, number, plan_id):
            return False
        zone = self.current(db, user)["zone"]
        self.repository.depart(db, user, number + 1, zone, plan_id)
        return True

    def erase(self, db: Connection, user: str):
        self.repository.erase(db, user)

    def _anchor_week(self, db, user, voyage, day, started):
        # An earlier agreement extends the same grid without moving any existing closed week.
        anchor = date.fromisoformat(voyage["anchor"] or day)
        gap = (anchor - date.fromisoformat(day)).days
        if gap > 0:
            anchor -= timedelta(weeks=(gap + 6) // 7)
        self.repository.set_anchor(db, user, voyage["number"], anchor.isoformat(), started)

    def _eligible_week(self, number, week, weeks, since, repeats):
        """The latest closed week that meets the earlier weekly policy."""
        qualified = {
            index
            for index, (count, total) in weeks.items()
            if 0 <= index < week and count * 4 >= total * (2 if number == 1 else 3)
        }
        if number >= 3:
            qualified = {i for i in qualified if i - 1 in qualified}
        if number == 2:
            qualified = {
                i
                for i in qualified
                if any(date.fromisoformat(d) < since + timedelta(days=7 * (i + 1)) for d in repeats)
            }
        return max(qualified, default=None)

    def _archives(self, db, user, number):
        saved = []
        for i in range(1, number):
            days, repeats = set(), set()
            for day, source in self.repository.finished_days(db, user, i):
                days.add(day)
                if source and source < day:
                    repeats.add(day)
            saved.append({"number": i, "stage": growth(days, repeats), "practice_days": len(days)})
        return saved
