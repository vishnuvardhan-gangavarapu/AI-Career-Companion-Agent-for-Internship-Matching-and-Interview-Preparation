from pathlib import Path
from typing import List
from importlib import import_module

try:
    settings_library = import_module("pydantic_settings")
    BaseSettings = settings_library.BaseSettings
    SettingsConfigDict = settings_library.SettingsConfigDict
except ModuleNotFoundError:
    try:
        BaseSettings = import_module("pydantic.v1").BaseSettings
    except ModuleNotFoundError:
        BaseSettings = import_module("pydantic").BaseSettings
    SettingsConfigDict = None

BASE_DIR = Path(__file__).resolve().parent.parent.parent
STORAGE_ROOT = BASE_DIR / "storage" / "users"
STORAGE_ROOT.mkdir(parents=True, exist_ok=True)


class Settings(BaseSettings):
    DATABASE_URL: str
    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    GROQ_API_KEY: str = ""
    GROQ_REASONING_MODEL: str = "openai/gpt-oss-120b"
    GROQ_FAST_MODEL: str = "openai/gpt-oss-20b"
    CORS_ORIGINS: str = "http://localhost:5173"

    if SettingsConfigDict is not None:
        model_config = SettingsConfigDict(
            env_file=str(BASE_DIR / ".env"),
            env_file_encoding="utf-8",
            extra="ignore",
        )
    else:
        class Config:
            env_file = str(BASE_DIR / ".env")
            env_file_encoding = "utf-8"
            extra = "ignore"

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


settings = Settings()