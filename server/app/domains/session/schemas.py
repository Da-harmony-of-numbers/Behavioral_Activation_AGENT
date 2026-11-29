from typing import Literal
from uuid import UUID

from pydantic import ConfigDict, Field, model_validator

from app.core.schemas import StrictModel
from app.domains.planning.schemas import LifeArea, Task, Window


class SessionCreated(StrictModel):
    access_token: str = Field(...)
    session_id: str = Field(...)


class ValueProfile(StrictModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    display_name: str = Field(default="", max_length=12)
    age: int | None = Field(default=None, ge=0, le=120)
    gender: str = Field(default="", max_length=40)
    routine: str = Field(default="", max_length=160)
    preference: str = Field(default="", max_length=160)
    availability: Window | None = None
    first_task: Task | None = None
    area: LifeArea
    value: str = Field(default="", max_length=240)
    status: Literal["AREA_ONLY", "VALUE_CONFIRMED"]

    @model_validator(mode="after")
    def check_value(self):
        if bool(self.value) != (self.status == "VALUE_CONFIRMED"):
            raise ValueError("Value must match onboarding status")
        return self


class Preferences(StrictModel):
    value_profile: ValueProfile | None = Field(default=None, exclude_if=lambda v: v is None)
    haptics: bool = Field(True)
    notification_enabled: bool = Field(False)
    onboarding_complete: bool = Field(False)
    pet_name: str = Field("느루", min_length=1, max_length=20)
    quiet_end: str = Field("09:00", pattern="^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    quiet_start: str = Field("21:00", pattern="^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    reduced_motion: bool = Field(False)
    reminder_time: str = Field("18:00", pattern="^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    timezone: str = Field("Asia/Seoul")
    tone: Literal["calm", "friendly"] = Field("calm")


class PreferencesRequest(StrictModel):
    request_id: UUID = Field(...)
    settings: Preferences = Field(...)
