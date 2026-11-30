from typing import Annotated, Literal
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
    # An action the person wrote before their value was set. It isn't a plan until they approve one.
    action_candidate: str | None = Field(
        default=None, max_length=160, exclude_if=lambda v: v is None
    )
    area: LifeArea
    value: str = Field(default="", max_length=240)
    status: Literal["AREA_ONLY", "VALUE_CONFIRMED"]

    @model_validator(mode="after")
    def check_value(self):
        if bool(self.value) != (self.status == "VALUE_CONFIRMED"):
            raise ValueError("Value must match onboarding status")
        return self


# Basic information entered before an area is chosen. It moves into the profile with the area.
class OnboardingDraft(StrictModel):
    display_name: str = Field(default="", max_length=12)
    routine: str = Field(default="", max_length=160)


OnboardingStep = Literal["basics", "area", "value", "readiness", "first_plan", "done"]


class Preferences(StrictModel):
    value_profile: ValueProfile | None = Field(default=None, exclude_if=lambda v: v is None)
    onboarding_draft: OnboardingDraft | None = Field(default=None, exclude_if=lambda v: v is None)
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


class OnboardingBasics(StrictModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    request_id: UUID = Field(...)
    step: Literal["basics"]
    display_name: str = Field(default="", max_length=12)
    routine: str = Field(default="", max_length=160)


class OnboardingArea(StrictModel):
    request_id: UUID = Field(...)
    step: Literal["area"]
    area: LifeArea


class OnboardingProfile(StrictModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    request_id: UUID = Field(...)
    step: Literal["profile"]
    area: LifeArea
    value: str = Field(min_length=1, max_length=240)
    preference: str = Field(default="", max_length=160)
    action_candidate: str = Field(default="", max_length=160)
    # Only checked for safety. It's never saved in the profile.
    note: str = Field(default="", max_length=500)


OnboardingRequest = Annotated[
    OnboardingBasics | OnboardingArea | OnboardingProfile, Field(discriminator="step")
]
