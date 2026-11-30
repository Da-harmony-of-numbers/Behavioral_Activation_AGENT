from datetime import date
from typing import Literal

from pydantic import Field

from app.core.schemas import Model


class PlazaWorld(Model):
    place: Literal["tram_plaza"]
    voyage: int
    legacy_stage: int
    practice_days: int
    stage: Literal[0, 1, 2, 3]
    cat_found_on: str | None
    departed_on: str | None = None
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


class GoalDepartureRequest(Model):
    request_id: str = Field(min_length=1, max_length=100)
    local_day: date


class EarthRequest(Model):
    request_id: str = Field(min_length=1, max_length=100)
    action: Literal["begin", "depart", "link"]
    task_id: str | None = None
    world: int = Field(ge=0)
    plan_id: str | None = None
