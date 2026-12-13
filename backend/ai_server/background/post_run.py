import logging
from sqlalchemy import select

from ai_server.context.long_term_memory import save_long_term_memory
from ai_server.context.short_term_memory import manage_short_term_memory
from ai_server.llm.chat import groq_llm
from ai_server.nodes.have_LTM import have_LTM
from chat_server.models import ConversationModel
from utils.database import SessionLocal

logger = logging.getLogger(__name__)


async def run_post_chat_housekeeping(
    graph,
    config: dict,
    chat_id: int,
    user_id: int,
    user_query: str,
    final_response: str,
    is_new_chat: bool,
):
    try:
        # 1. Generate clean chat title on first message
        if is_new_chat:
            title_resp = await groq_llm.ainvoke([
                (
                    "system",
                    "Create a short title (3-4 words max) for the conversation. Return only the title.",
                ),
                ("human", user_query),
            ])
            new_title = title_resp.content.strip().strip('"')
            if new_title:
                async with SessionLocal() as db:
                    res = await db.execute(
                        select(ConversationModel).where(
                            ConversationModel.convo_id == chat_id
                        )
                    )
                    convo = res.scalar_one_or_none()
                    if convo:
                        convo.title = new_title
                        await db.commit()

        # 2. Check & store Long-Term Memory
        snapshot = await graph.aget_state(config)
        state_vals = dict(snapshot.values)
        state_vals["user_query"] = user_query
        state_vals["final_response"] = final_response

        ltm_check = await have_LTM(state_vals)
        if ltm_check.get("should_store_memory"):
            state_vals["should_store_memory"] = True
            await save_long_term_memory(state_vals, config)

        # 3. Manage Short-Term Memory (summarize & trim checkpoint messages if > MAX_TOKENS)
        stm_updates = await manage_short_term_memory(state_vals)
        if stm_updates:
            await graph.aupdate_state(config, stm_updates)

    except Exception:
        logger.exception("Post-chat housekeeping failed for chat_id=%s", chat_id)