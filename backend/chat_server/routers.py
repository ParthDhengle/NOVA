
from fastapi import APIRouter, HTTPException, Request, Depends
from fastapi.responses import StreamingResponse

from .schemas import MessageRequest
from .services import (
    start_chat_run,
    stream_chat_run,
    get_active_run,
)

from user_server.services import is_authenticated


chat_router = APIRouter(prefix="/api/chat")


@chat_router.post("/start_chat")
async def start_chat(
    body: MessageRequest,
    request: Request,
    current_user=Depends(is_authenticated),
):

    graph = request.app.state.graph

    user_id = str(current_user.id)

    return await start_chat_run(
        graph,
        body,
        user_id,
    )


@chat_router.get("/{chat_id}/stream")
async def stream_run(
    chat_id: str,
    run_id: str,
    current_user=Depends(is_authenticated),
):

    user_id = str(current_user.id)

    run = get_active_run(
        run_id=run_id,
        chat_id=chat_id,
        user_id=user_id,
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
