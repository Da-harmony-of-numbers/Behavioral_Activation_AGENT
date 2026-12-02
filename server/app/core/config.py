from pathlib import Path

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="BA_", env_file=".env", extra="ignore")
    data_dir: Path = Path("data")
    habit_model: str | None = None
    cors_origins: str = "http://localhost:8081,http://127.0.0.1:8081"
    # Voice calls. Without a key the app offers text chat only.
    openai_api_key: str | None = Field(
        default=None, validation_alias=AliasChoices("BA_OPENAI_API_KEY", "OPENAI_API_KEY")
    )
    realtime_model: str = "gpt-realtime-2.1"
    realtime_voice: str = "marin"
    realtime_transcription: str = "gpt-4o-mini-transcribe"
    # Optional onboarding and periodic checks; chat safety is always active.
    care_checks: bool = False
