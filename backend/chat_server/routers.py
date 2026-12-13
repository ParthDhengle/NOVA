from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from ai_server.service import resume_chat_approval, stream_chat
from user_server.services import is_authenticated
from utils.database import get_db

from .schemas import ConversationUpdateRequest, MessageRequest
from .services import (
    delete_conversation,
    get_chat,
    get_conversations,
    update_conversation,
)

chat_router = APIRouter(prefix="/api/chat")


class ApprovalDecisionRequest(BaseModel):
    approved: bool
    arguments: dict | None = None


# STREAM CHAT (Single Unified Endpoint)
@chat_router.post("")
async def chat_endpoint(
    body: MessageRequest,
    request: Request,
    current_user=Depends(is_authenticated),
):
    return StreamingResponse(
        stream_chat(
            graph=request.app.state.graph,
            body=body,
            user_id=current_user.id,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


# RESUME HITL APPROVAL
@chat_router.post("/{chat_id}/approve")
async def approve_chat_tool(
    chat_id: int,
    body: ApprovalDecisionRequest,
    request: Request,
    current_user=Depends(is_authenticated),
):
    return StreamingResponse(
        resume_chat_approval(
            graph=request.app.state.graph,
            chat_id=chat_id,
            user_id=current_user.id,
            approved=body.approved,
            arguments=body.arguments,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


# LIST CONVERSATIONS
@chat_router.get("/conversations")
async def list_conversations(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user=Depends(is_authenticated),
    db: AsyncSession = Depends(get_db),
):
    return await get_conversations(
        user_id=current_user.id,
        db=db,
        limit=limit,
        offset=offset,
    )


# GET CONVERSATION
@chat_router.get("/{chat_id}")
async def retrieve_chat(
    chat_id: int,
    current_user=Depends(is_authenticated),
    db: AsyncSession = Depends(get_db),
):
    chat = await get_chat(
        chat_id=chat_id,
        user_id=current_user.id,
        db=db,
    )
    if not chat:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return chat


# UPDATE CONVERSATION
@chat_router.patch("/{chat_id}")
async def edit_chat(
    chat_id: int,
    body: ConversationUpdateRequest,
    current_user=Depends(is_authenticated),
    db: AsyncSession = Depends(get_db),
):
    chat = await update_conversation(
        chat_id=chat_id,
        user_id=current_user.id,
        body=body,
        db=db,
    )
    if not chat:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return chat


# DELETE CONVERSATION
@chat_router.delete("/{chat_id}")
async def remove_chat(
    chat_id: int,
    current_user=Depends(is_authenticated),
    db: AsyncSession = Depends(get_db),
):
    deleted = await delete_conversation(
        chat_id=chat_id,
        user_id=current_user.id,
        db=db,
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return {"message": "Conversation deleted successfully"}