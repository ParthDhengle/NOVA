
from fastapi import (
    APIRouter,
    HTTPException,
    Request,
    Depends,
    Query,
)
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from .schemas import (MessageRequest,ConversationUpdateRequest,CancelRunRequest)
from .services import (
    start_chat_run,
    stream_chat_run,
    get_active_run,
    get_conversations,
    get_chat,
    update_conversation,
    delete_conversation,
    cancel_chat_run,
)

from utils.database import get_db
from user_server.services import is_authenticated


chat_router = APIRouter(prefix="/api/chat")


# START CHAT
@chat_router.post("/start_chat")
async def start_chat(
    body: MessageRequest,
    request: Request,
    current_user=Depends(is_authenticated),
    db: AsyncSession = Depends(get_db),
):
    return await start_chat_run(
        graph=request.app.state.graph,
        body=body,
        user_id=current_user.id,
        db=db,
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
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )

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
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )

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
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )

    return {"message": "Conversation deleted successfully"}


# CANCEL RUN
@chat_router.post("/{chat_id}/cancel")
async def cancel_run(
    chat_id: int,
    body: CancelRunRequest,
    current_user=Depends(is_authenticated),
):
    cancelled = await cancel_chat_run(
        chat_id=chat_id,
        run_id=body.run_id,
        user_id=current_user.id,
    )

    if not cancelled:
        raise HTTPException(
            status_code=404,
            detail="Active run not found",
        )

    return {"message": "Run cancellation requested"}

# STREAM RUN
@chat_router.get("/{chat_id}/stream")
async def stream_run(
    chat_id: int,
    run_id: str,
    current_user=Depends(is_authenticated),
):
    run = get_active_run(
        run_id=run_id,
        chat_id=chat_id,
        user_id=current_user.id,
    )

    if not run:
        raise HTTPException(
            status_code=404,
            detail="Run not found",
        )

    return StreamingResponse(
        stream_chat_run(run_id, run),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )
