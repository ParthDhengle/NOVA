from datetime import datetime
from enum import Enum
from uuid import uuid4

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from utils.database import Base


class MCPAuthType(str, Enum):
    NONE = "none"
    APIKEY = "api_key"  # Matched to frontend AuthType ('none' | 'api_key' | 'oauth')
    OAUTH = "oauth"


class MCPServerModel(Base):
    __tablename__ = "mcp_servers"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(
        Integer,
        ForeignKey("user_table.user_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    server_url = Column(Text, nullable=False)

    auth_type = Column(
        SAEnum(
            MCPAuthType,
            native_enum=False,
            length=20,
            values_callable=lambda obj: [e.value for e in obj],
        ),
        nullable=False,
        default=MCPAuthType.NONE,
    )

    # API Key Auth (Encrypted)
    api_key = Column(Text, nullable=True)

    # OAuth 2.1 Auth (Tokens & Secret Encrypted)
    oauth_access_token = Column(Text, nullable=True)
    oauth_refresh_token = Column(Text, nullable=True)
    oauth_client_id = Column(Text, nullable=True)
    oauth_client_secret = Column(Text, nullable=True)
    oauth_token_endpoint = Column(Text, nullable=True)
    oauth_expires_at = Column(DateTime(timezone=True), nullable=True)

    # Discovered tools cache & status diagnostics
    tools = Column(JSON, nullable=False, default=list)
    last_error = Column(Text, nullable=True)

    created_at = Column(DateTime, nullable=False, default=datetime.now)
    updated_at = Column(
        DateTime, nullable=False, default=datetime.now, onupdate=datetime.now
    )