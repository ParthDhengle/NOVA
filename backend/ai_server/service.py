import asyncio
import json
import logging
from datetime import datetime

from langchain_core.messages import HumanMessage
from langgraph.types import Command
from sqlalchemy import select

from ai_server.background.post_run import run_post_chat_housekeeping
from chat_server.models import ConversationModel, MessageModel
from chat_server.schemas import MessageRequest
from utils.database import SessionLocal

logger = logging.getLogger(__name__)


def sse_event(payload: dict) -> str:
    return f"data: {json.dumps(payload)}\n\n"


async def prepare_conversation(body: MessageRequest, user_id: int) -> tuple[int, bool]:
    """Creates/validates the conversation, saves user message, and returns (chat_id, is_new_chat)."""
    is_new_chat = False
    async with SessionLocal() as db:
        if body.chat_id:
            result = await db.execute(
                select(ConversationModel).where(
                    ConversationModel.convo_id == int(body.chat_id),
                    ConversationModel.user_id == user_id,
                    ConversationModel.deleted_at.is_(None),
                )
            )
            conversation = result.scalar_one_or_none()
            if not conversation:
                raise ValueError("Conversation not found")
        else:
            is_new_chat = True
            # Instant placeholder title; real LLM title generates in post-run background task
            placeholder_title = body.message.strip()[:45] or "New Chat"
            conversation = ConversationModel(
                user_id=user_id,
                title=placeholder_title,
                project_id=body.project_id,
            )
            db.add(conversation)
            await db.flush()

        db.add(
            MessageModel(
                convo_id=conversation.convo_id,
                role="user",
                content=body.message,
            )
        )
        conversation.updated_at = datetime.now()
        await db.commit()
        return conversation.convo_id, is_new_chat


async def save_assistant_message(chat_id: int, content: str) -> None:
    async with SessionLocal() as db:
        result = await db.execute(
            select(ConversationModel).where(
                ConversationModel.convo_id == chat_id,
                ConversationModel.deleted_at.is_(None),
            )
        )
        conversation = result.scalar_one_or_none()
        if not conversation:
            return

        db.add(
            MessageModel(
                convo_id=chat_id,
                role="assistant",
                content=content,
            )
        )
        conversation.updated_at = datetime.now()
        await db.commit()


async def _execute_graph_stream(
    graph,
    graph_input,
    config: dict,
    chat_id: int,
    user_id: int,
    user_query: str = "",
    is_new_chat: bool = False,
):
    """Shared SSE generator for initial chat execution and HITL approval resumption."""
    streamed_tokens: list[str] = []
    final_response: str | None = None
    interrupted = False

    try:
        async for chunk in graph.astream(
            graph_input,
            config=config,
            stream_mode=["updates", "custom"],
            version="v2",
        ):
            event_type = chunk["type"]

            if event_type == "custom":
                data = chunk["data"]
                if data.get("type") == "message_delta" and data.get("delta"):
                    streamed_tokens.append(data["delta"])
                yield sse_event(data)

            elif event_type == "updates":
                data = chunk["data"]

                # Catch native LangGraph HITL interrupt()
                if "__interrupt__" in data:
                    interrupted = True
                    intr = data["__interrupt__"][0]
                    yield sse_event(intr.value)
                    break

                for node_name, node_update in data.items():
                    if node_name == "response" and isinstance(node_update, dict):
                        resp = node_update.get("final_response")
                        if isinstance(resp, str):
                            final_response = resp

                    yield sse_event({"type": "node_completed", "node": node_name})

        if interrupted:
            # Pause stream cleanly while waiting for POST /api/chat/{chat_id}/approve
            return

        content_to_save = final_response or "".join(streamed_tokens)
        if content_to_save:
            await save_assistant_message(chat_id=chat_id, content=content_to_save)

        yield sse_event({"type": "run_complete"})

        # Non-blocking background housekeeping (title, LTM extraction, STM compression)
        asyncio.create_task(
            run_post_chat_housekeeping(
                graph=graph,
                config=config,
                chat_id=chat_id,
                user_id=user_id,
                user_query=user_query,
                final_response=content_to_save,
                is_new_chat=is_new_chat,
            )
        )

    except asyncio.CancelledError:
        logger.info("Client aborted stream for chat_id=%s", chat_id)
        partial = "".join(streamed_tokens).strip()
        if partial:
            await save_assistant_message(chat_id=chat_id, content=partial)
        raise

    except Exception:
        logger.exception("NOVA execution failed. chat_id=%s", chat_id)
        yield sse_event({"type": "error", "message": "The agent execution failed."})


async def stream_chat(graph, body: MessageRequest, user_id: int):
    """Single SSE generator for POST /api/chat."""
    try:
        chat_id, is_new_chat = await prepare_conversation(body, user_id)
    except ValueError as exc:
        yield sse_event({"type": "error", "message": str(exc)})
        return

    yield sse_event({"type": "chat_init", "chat_id": str(chat_id)})
    yield sse_event({"type": "run_start"})

    config = {
        "configurable": {
            "thread_id": str(chat_id),
            "user_id": str(user_id),
        }
    }
    initial_state = {
        "messages": [HumanMessage(content=body.message)],
        "user_query": body.message,
    }

    async for event in _execute_graph_stream(
        graph=graph,
        graph_input=initial_state,
        config=config,
        chat_id=chat_id,
        user_id=user_id,
        user_query=body.message,
        is_new_chat=is_new_chat,
    ):
        yield event


async def resume_chat_approval(
    graph,
    chat_id: int,
    user_id: int,
    approved: bool,
    arguments: dict | None = None,
):
    """Resumes a paused LangGraph execution after user HITL approval/rejection."""
    config = {
        "configurable": {
            "thread_id": str(chat_id),
            "user_id": str(user_id),
        }
    }
    resume_cmd = Command(
        resume={
            "approved": approved,
            "arguments": arguments,
        }
    )

    async for event in _execute_graph_stream(
        graph=graph,
        graph_input=resume_cmd,
        config=config,
        chat_id=chat_id,
        user_id=user_id,
    ):
        yield event