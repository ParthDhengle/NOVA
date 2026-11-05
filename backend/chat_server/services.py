import asyncio
import json
import logging
from uuid import uuid4
from langchain_core.messages import HumanMessage
from .schemas import MessageRequest,ConversationUpdateRequest
from sqlalchemy.ext.asyncio import AsyncSession
from .models import ConversationModel,MessageModel
from datetime import datetime
from sqlalchemy import select, desc
from utils.database import SessionLocal
from ai.llm.chat import groq_llm
logger = logging.getLogger(__name__)
# Temporary in-memory tracking of active executions.
active_runs: dict[str, dict] = {}



# ---------------------------------------------------------
# LIST CONVERSATIONS
# ---------------------------------------------------------
async def get_conversations(user_id:int,db:AsyncSession,limit:int=20,offset:int=0):
    result=await db.execute(
        select(ConversationModel).where(
            ConversationModel.user_id==user_id,
            ConversationModel.deleted_at.is_(None),
        ).order_by(
            desc(ConversationModel.pinned),
            desc(ConversationModel.updated_at),
        ).limit(limit).offset(offset)
    )
    conversations=result.scalars().all()
    return [
        {
            "id": conversation.convo_id,
            "title": conversation.title,
            "project_id": conversation.project_id,
            "pinned": conversation.pinned,
            "archived": conversation.archived,
            "created_at": conversation.created_at,
            "updated_at": conversation.updated_at,
        }
        for conversation in conversations
    ]

# ---------------------------------------------------------
# GET CONVERSATION
# ---------------------------------------------------------
async def get_chat(chat_id:int,user_id:int,db:AsyncSession):
    result=await db.execute(
        select(ConversationModel).where(
            ConversationModel.convo_id==chat_id,
            ConversationModel.user_id==user_id,
            ConversationModel.deleted_at.is_(None),
        )
    )
    conversation=result.scalar_one_or_none()
    if not conversation:
        return None

    message_result=await db.execute(
        select(MessageModel).where(
            MessageModel.convo_id==chat_id,
            MessageModel.deleted_at.is_(None),
        ).order_by(MessageModel.created_at.asc(),MessageModel.message_id.asc())
    )
    messages = message_result.scalars().all()

    return {
        "id": conversation.convo_id,
        "title": conversation.title,
        "project_id": conversation.project_id,
        "pinned": conversation.pinned,
        "archived": conversation.archived,
        "created_at": conversation.created_at,
        "updated_at": conversation.updated_at,
        "messages": [
            {
                "id": message.message_id,
                "role": message.role,
                "content": message.content,
                "created_at": message.created_at,
            }
            for message in messages
        ],
    }

# ---------------------------------------------------------
# UPDATE CONVERSATION
# ---------------------------------------------------------

async def update_conversation(
    chat_id: int,
    user_id: int,
    body: ConversationUpdateRequest,
    db: AsyncSession,
):
    result = await db.execute(
        select(ConversationModel).where(
            ConversationModel.convo_id == chat_id,
            ConversationModel.user_id == user_id,
            ConversationModel.deleted_at.is_(None),
        )
    )

    conversation = result.scalar_one_or_none()

    if not conversation:
        return None

    updates = body.model_dump(exclude_unset=True)

    for field, value in updates.items():
        setattr(conversation, field, value)

    conversation.updated_at = datetime.now()

    await db.commit()
    await db.refresh(conversation)

    return {
        "id": conversation.convo_id,
        "title": conversation.title,
        "project_id": conversation.project_id,
        "pinned": conversation.pinned,
        "archived": conversation.archived,
        "created_at": conversation.created_at,
        "updated_at": conversation.updated_at,
    }


# ---------------------------------------------------------
# DELETE CONVERSATION
# ---------------------------------------------------------

async def delete_conversation(
    chat_id: int,
    user_id: int,
    db: AsyncSession,
):
    result = await db.execute(
        select(ConversationModel).where(
            ConversationModel.convo_id == chat_id,
            ConversationModel.user_id == user_id,
            ConversationModel.deleted_at.is_(None),
        )
    )

    conversation = result.scalar_one_or_none()

    if not conversation:
        return False

    conversation.deleted_at = datetime.now()

    await db.commit()

    return True

# ---------------------------------------------------------
# START CHAT
# ---------------------------------------------------------
async def execute_graph(graph,initial_state,config,queue,run_id):
    run = active_runs.get(run_id)
    if not run:
        return
    final_response = None
    try:
        async for chunk in graph.astream(
            initial_state,
            config=config,
            stream_mode=["updates", "custom"],
            version="v2",
        ):
            event_type = chunk["type"]
           # CUSTOM EVENTS
            if event_type == "custom":
                event = {
                    **chunk["data"],
                    "run_id": run_id,
                }

                await queue.put(event)
            # NODE UPDATES
            elif event_type == "updates":
                for node_name, node_update in chunk["data"].items():

                    if node_name == "response":
                        response = node_update.get("final_response")

                        if isinstance(response, str):
                            final_response = response

                    await queue.put({
                        "type": "node_completed",
                        "node": node_name,
                        "run_id": run_id,
                    })
        if final_response:
            await save_assistant_message(
                chat_id=run["chat_id"],
                content=final_response,
            )      
        run["status"] = "completed"
        await queue.put({
            "type": "run_complete",
            "run_id": run_id,
        })
    except asyncio.CancelledError:
        run["status"] = "cancelled"
        await queue.put({
            "type": "run_cancelled",
            "run_id": run_id,
        })
        raise
    except Exception:
        logger.exception(
            "NOVA execution failed. run_id=%s",
            run_id,
        )
        run["status"] = "failed"
        await queue.put({
            "type": "error",
            "run_id": run_id,
            "message": "The agent execution failed.",
        })
    finally:
        await queue.put(None)

async def create_user_message(body:MessageRequest,user_id:int,db:AsyncSession):
    if body.chat_id:
        result=await db.execute(
            select(ConversationModel).where(
                ConversationModel.convo_id == body.chat_id,
                ConversationModel.user_id == user_id,
                ConversationModel.deleted_at.is_(None),
            )
        )
        conversation=result.scalar_one_or_none()
        if not conversation:
            raise ValueError("Conversation not found")
    else:
        message = [
        ("system", "Create a short title (3-4 words max) for the user's conversation based on their first message. Return only the title.")            
        ("human", body.message),
        ]

        title = groq_llm.invoke(message).content.strip()
        conversation=ConversationModel(
            user_id=user_id,
            title=title,
            project_id=body.project_id,
        )
        db.add(conversation)
        await db.flush()
    message = MessageModel(
        convo_id=conversation.convo_id,
        role="user",
        content=body.message,
    )
    db.add(message)
    conversation.updated_at = datetime.now()
    await db.commit()
    await db.refresh(message)
    return conversation.convo_id, message.message_id


async def save_assistant_message(chat_id: int, content: str):
    async with SessionLocal() as db:
        result = await db.execute(
            select(ConversationModel).where(
                ConversationModel.convo_id == chat_id,
                ConversationModel.deleted_at.is_(None),
            )
        )

        conversation = result.scalar_one_or_none()

        if not conversation:
            raise ValueError("Conversation not found")

        message = MessageModel(
            convo_id=chat_id,
            role="assistant",
            content=content,
        )

        db.add(message)

        conversation.updated_at = datetime.now()

        await db.commit()


async def start_chat_run(graph,body: MessageRequest,user_id: int,db:AsyncSession):
    chat_id, message_id = await create_user_message(body,user_id,db,)
    run_id = str(uuid4())
    await db.commit()
    queue = asyncio.Queue()
    active_runs[run_id] = {
        "chat_id": chat_id,
        "user_id": user_id,
        "queue": queue,
        "task": None,
        "status": "running",
    }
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
    task = asyncio.create_task(execute_graph(graph,initial_state,config,queue,run_id))
    active_runs[run_id]["task"] = task
    return {
        "chat_id": chat_id,
        "run_id": run_id,
        "message_id": message_id,
    }

#stream----------------------------------------------------------------------
def get_active_run(
    run_id: str,
    chat_id: int,
    user_id: int,
):
    run = active_runs.get(run_id)
    if (
        not run
        or run["user_id"] != user_id
        or run["chat_id"] != chat_id
    ):
        return None
    return run


async def stream_chat_run(run_id: str, run: dict):
    queue = run["queue"]
    while True:
        event = await queue.get()
        if event is None:
            active_runs.pop(run_id, None)
            break
        yield f"data: {json.dumps(event)}\n\n"
    


# ---------------------------------------------------------
# CANCEL RUN
# ---------------------------------------------------------
async def cancel_chat_run(
    chat_id: int,
    run_id: str,
    user_id: int,
):
    run = active_runs.get(run_id)

    if (
        not run
        or run["chat_id"] != chat_id
        or run["user_id"] != user_id
        or run["status"] != "running"
    ):
        return False

    task = run.get("task")

    if not task or task.done():
        return False

    task.cancel()
    return True