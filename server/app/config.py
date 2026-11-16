from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="BA_", env_file=".env", extra="ignore")
    data_dir: Path = Path("data")
    model_provider: Literal["demo", "anthropic"] = "demo"
    model_name: str = ""
    anthropic_api_key: SecretStr | None = Field(default=None, validation_alias="ANTHROPIC_API_KEY")
    cors_origins: str = "http://localhost:8081,http://127.0.0.1:8081"
