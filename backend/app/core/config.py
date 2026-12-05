from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    project_name: str = "SpotyTube API"
    api_v1_prefix: str = "/api/v1"

    database_url: str = "sqlite:///./spotytube.db"

    debug: bool = True

    # Authentication configuration
    secret_key: SecretStr
    jwt_algorithm: Literal["HS256"] = "HS256"

    access_token_expire_minutes: int = 10
    refresh_token_expire_days: int = 30

    # Media server discovery
    server_request_timeout_seconds: float = 5.0
    catalogue_max_bytes: int = 2_000_000
    allow_loopback_server_hosts: bool = False

    # MediaMTX control API (supervision and playback stop)
    mediamtx_api_enabled: bool = True
    mediamtx_api_url: str = "http://127.0.0.1:9997"
    mediamtx_api_timeout_seconds: float = 2.0
    mediamtx_start_timeout_seconds: float = 30.0

    # Media pagination
    media_default_page_size: int = 20
    media_max_page_size: int = 100

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


# pydantic charge les parametres depuis le fichier .env.
# pylance ne detecte pas cette injection automatiquement.
settings = Settings()  # pyright: ignore[reportCallIssue]
