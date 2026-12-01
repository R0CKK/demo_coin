from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

_ENV_FILE = Path(__file__).resolve().parent / ".env"


class Settings(BaseSettings):
    gee_project_id: str | None = None
    gee_service_account_json: str | None = None
    default_provider: str = "planetary_computer"  # "planetary_computer" | "gee"
    climate_trace_base_url: str = "https://api.climatetrace.org/v7"
    overpass_url: str = "https://overpass-api.de/api/interpreter"
    buffer_pool_pct: float = 15.0
    uncertainty_pct: float = 20.0
    agb_model_path: str | None = None
    satellite_timeout_sec: float = 20.0
    area_context_timeout_sec: float = 10.0
    database_url: str | None = None

    model_config = SettingsConfigDict(env_file=str(_ENV_FILE), extra="ignore")


settings = Settings()
