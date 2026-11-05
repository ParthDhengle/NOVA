
from datetime import datetime
from pydantic import BaseModel, Field


class MessageRequest(BaseModel):
    message: str = Field(min_length=1, max_length=20000)
    chat_id: int | None = None
    project_id: int | None = None
    agent_id: str | None = None
    model_id: str | None = None
    tool_ids: list[str] = Field(default_factory=list)
    connector_ids: list[str] = Field(default_factory=list)
    file_ids: list[str] = Field(default_factory=list)


class StartRunResponse(BaseModel):
    chat_id: int
    run_id: str
    message_id: int


class MessageResponse(BaseModel):
    id: int
    role: str
    content: str | None
    created_at: datetime


class ConversationResponse(BaseModel):
    id: int
    title: str
    project_id: int | None
    pinned: bool
    archived: bool
    created_at: datetime
    updated_at: datetime


class ChatDetailResponse(ConversationResponse):
    messages: list[MessageResponse]
    active_run_id: str | None = None


class ConversationUpdateRequest(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    pinned: bool | None = None
    archived: bool | None = None

class CancelRunRequest(BaseModel):
    run_id: str