import base64
import hashlib
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    SQLALCHEMY_DB_URL: str
    LANGGRAPH_DB_URL: str
    GEMINI_API_KEY: str
    ACCESS_TOKEN_EXPIRE_MINUTES: int
    ALGORITHM: str
    SECRET_KEY: str
    MCP_ENCRYPTION_KEY: str | None = None

    @model_validator(mode="after")
    def ensure_mcp_encryption_key(self) -> "Settings":
        # Derive a valid 32-byte URL-safe base64 Fernet key if not explicitly set
        if not self.MCP_ENCRYPTION_KEY:
            digest = hashlib.sha256(self.SECRET_KEY.encode("utf-8")).digest()
            self.MCP_ENCRYPTION_KEY = base64.urlsafe_b64encode(digest).decode("ascii")
        return self


settings = Settings()