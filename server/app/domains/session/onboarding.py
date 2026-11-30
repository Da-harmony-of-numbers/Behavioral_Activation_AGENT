from sqlite3 import Connection

from app.core.errors import DomainError

from .schemas import OnboardingStep, ValueProfile
from .service import SessionService


class OnboardingService:
    """Saves what the person has confirmed so far.

    It never marks onboarding as finished. That depends on readiness and the first approved plan.
    """

    def __init__(self, sessions: SessionService):
        self.sessions = sessions

    def save(self, db: Connection, session: dict, payload: dict) -> None:
        sid = session["session_id"]
        settings = self.sessions.load_settings(db, sid)
        save = {"basics": save_basics, "area": save_area, "profile": save_profile}
        self.sessions.save_settings(db, sid, save[payload["step"]](settings, payload))


def save_basics(settings: dict, payload: dict) -> dict:
    basics = {key: payload[key] for key in ("display_name", "routine")}
    profile = settings.get("value_profile")
    if profile:
        return {**settings, "value_profile": {**profile, **basics}}
    return {**settings, "onboarding_draft": basics}


def save_area(settings: dict, payload: dict) -> dict:
    profile = settings.get("value_profile") or {}
    if profile.get("status") == "VALUE_CONFIRMED":
        raise DomainError("PROFILE_CONFIRMED", "이미 정한 가치가 있어요. 내 정보에서 바꿔 주세요.")
    if profile.get("area") == payload["area"]:
        return settings
    return with_profile(
        settings,
        area=payload["area"],
        value="",
        preference="",
        action_candidate=None,
        status="AREA_ONLY",
    )


def save_profile(settings: dict, payload: dict) -> dict:
    return with_profile(
        settings,
        area=payload["area"],
        value=payload["value"],
        preference=payload["preference"],
        action_candidate=payload["action_candidate"] or None,
        status="VALUE_CONFIRMED",
    )


def with_profile(settings: dict, **changes) -> dict:
    """Update the profile. The first time, the basic information saved earlier moves into it."""
    saved = settings.get("value_profile") or settings.get("onboarding_draft") or {}
    profile = ValueProfile.model_validate({**saved, **changes}).model_dump(mode="json")
    rest = {key: value for key, value in settings.items() if key != "onboarding_draft"}
    return {**rest, "value_profile": profile}


def onboarding_step(settings: dict, *, ready: bool, approved: bool) -> OnboardingStep:
    """Return the step to show. Anyone who has ever approved a plan has finished onboarding."""
    profile = settings.get("value_profile")
    if approved:
        return "done"
    if not profile:
        return "area" if settings.get("onboarding_draft") is not None else "basics"
    if profile["status"] != "VALUE_CONFIRMED":
        return "value"
    return "first_plan" if ready else "readiness"
