from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="BA_", env_file=".env", extra="ignore")
    data_dir: Path = Path("data")
    habit_model: str | None = None
    cors_origins: str = "http://localhost:8081,http://127.0.0.1:8081"
    # 위기 표현 기반 안전 지원 모드. 기본값(False)에서는 텍스트 입력으로 지원 모드에 자동 전환하지 않는다.
    care_checks: bool = False
