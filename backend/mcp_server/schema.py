from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl


# -------------------------
# Connection configuration
# -------------------------

class MCPConnectionSchema(BaseModel):
    type: Literal["url"] = "url"
    url: HttpUrl


# -------------------------
# Authentication
# -------------------------

class MCPAuthenticationSchema(BaseModel):
    type: Literal["none", "api_key", "oauth"] = "none"
    api_key: str | None = None


# -------------------------
# Create MCP server
# -------------------------

class MCPServerCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    description: str | None = None

    connection: MCPConnectionSchema
    authentication: MCPAuthenticationSchema = Field(
        default_factory=MCPAuthenticationSchema
    )


# -------------------------
# Update MCP server
# -------------------------

class MCPServerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    description: str | None = None
    enabled: bool | None = None
    api_key: str | None = None


# -------------------------
# MCP server response
# -------------------------

class MCPServerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: str | None
    server_url: str
    transport: str = "streamable_http"
    auth_type: str
    status: Literal["connected", "disconnected", "pending_auth", "error"]
    tools: list[str] = Field(default_factory=list)
    permissions: list[str] = Field(default_factory=list)
    authorization_url: str | None = None
    last_error: str | None = None
    created_at: datetime
    updated_at: datetime