"""First-town progression, stored alongside approved mission completions."""

from sqlite3 import Connection

from .repository import PlazaRepository


def practice_steps(steps):
    """For earlier approved plans, retain the completion rule shown at approval."""
    return {s["id"] for s in steps if s.get("is_mva")} or {s["id"] for s in steps}


class Plaza:
    """Every method joins the caller's transaction."""

    def __init__(self, repository: PlazaRepository):
        self.repository = repository

    def ensure_origin(self, db: Connection, user: str):
        self.repository.ensure_origin(db, user)

    def record_practice_day(self, db: Connection, user: str, draft: dict, completed: set[str]):
        if draft.get("habit_id") and draft.get("mission_day") and draft["steps"]:
            if practice_steps(draft["steps"]) <= completed:
                self.repository.add_practice_day(db, user, draft["mission_day"])

    def depart(self, db: Connection, user: str, day: str) -> bool:
        """Record the plaza departure once. Returns False while the route is still closed."""
        town = self.snapshot(db, user)
        if town["stage"] < 3:
            return False
        self.repository.add_departure(db, user, town["place"], day, town["practice_days"])
        return True

    def snapshot(self, db: Connection, user: str) -> dict:
        # Same snapshot for state fetch, completion receipt replay and application restart.
        progress = self.repository.progress(db, user)
        days = progress["days"] if progress else 0
        stage = min(3, days)
        departed_on = self.repository.departed_on(db, user)
        return {
            "place": "tram_plaza",
            "voyage": progress["voyage"] if progress else 1,
            "legacy_stage": progress["xp_stage"] if progress else 0,
            "practice_days": days,
            "stage": stage,
            "cat_found_on": self.repository.first_practice_day(db, user),
            "departed_on": departed_on,
            # Departure keeps stage 3 and adds its own change, so the app plays only the farewell.
            "change_id": f"plaza-v1-{stage}" + ("-departed" if departed_on else ""),
        }

    def erase(self, db: Connection, user: str):
        self.repository.erase(db, user)
