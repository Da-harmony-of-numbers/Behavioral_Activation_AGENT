from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="BA_", env_file=".env", extra="ignore")
    data_dir: Path = Path("data")
    habit_model: str | None = None
    cors_origins: str = "http://localhost:8081,http://127.0.0.1:8081"
    # 우울 설문(PHQ-9)·안전 확인·지원 모드. 끄면 설문을 묻지 않고 입력으로 지원 모드에 들어가지 않는다.
    care_checks: bool = False
