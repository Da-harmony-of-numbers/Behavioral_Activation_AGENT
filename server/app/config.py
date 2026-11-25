from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="BA_", env_file=".env", extra="ignore")
    data_dir: Path = Path("data")
    habit_model: str | None = None
    cors_origins: str = "http://localhost:8081,http://127.0.0.1:8081"
