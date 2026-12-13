import logging
from .schemas import ConversationUpdateRequest
from sqlalchemy.ext.asyncio import AsyncSession
from .models import ConversationModel,MessageModel
from datetime import datetime
from sqlalchemy import select, desc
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
