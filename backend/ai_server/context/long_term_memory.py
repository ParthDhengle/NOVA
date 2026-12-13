
from langgraph.config import get_store

from ai_server.llm.chat import gemini_llm
from ai_server.schema.states import NOVAState

from pydantic import BaseModel, Field
from uuid import uuid4


class MemoryItem(BaseModel):
    value: str = Field(
        description="One concise, atomic, durable user fact."
    )


class MemoryExtraction(BaseModel):
    long_term_memory: list[MemoryItem] = Field(
        default_factory=list
    )


async def load_user_memory(state, config):

    store = get_store()

    user_id = config["configurable"]["user_id"]

    memories = await store.asearch(
        ("users", user_id),
        query=state["user_query"],
        limit=5,
    )

    return {
        "user_memory": [
            item.value for item in memories
        ]
    }


async def new_memory(state: NOVAState):

    ltm_model = gemini_llm.with_structured_output(
        MemoryExtraction
    )

    messages = [
        (
            "system",
            """
            Extract durable, useful user-specific facts
            for long-term memory.

            Rules:
            - Extract only facts explicitly stated or confirmed
              by the user.
            - Use assistant responses for context, not as
              independent evidence.
            - Each memory must contain one atomic fact.
            - Keep memories concise and self-contained.
            - Do not infer missing information.
            - Exclude temporary requests and generic knowledge.
            - Exclude sensitive personal information.
            - Return an empty list if nothing is worth retaining.
            """
        ),
        (
            "human",
            f"""
            User message:
            {state.get("user_query", "")}

            Assistant response:
            {state.get("final_response", "")}

            Existing memories:
            {state.get("user_memory", [])}
            """
        ),
    ]

    return await ltm_model.ainvoke(messages)


async def save_long_term_memory(
    state: NOVAState,
    config
):

    if not state.get("should_store_memory", False):
        return {}

    user_id = config["configurable"]["user_id"]

    store = get_store()

    extraction = await new_memory(state)

    saved_count = 0

    for memory in extraction.long_term_memory:

        value = memory.value.strip()

        if not value:
            continue

        existing = await store.asearch(
            ("users", user_id),
            query=value,
            limit=3,
        )

        duplicate = any(
            item.value.get("content", "").strip().lower()
            == value.lower()
            for item in existing
        )

        if duplicate:
            continue

        await store.aput(
            namespace=("users", user_id),
            key=str(uuid4()),
            value={
                "content": value
            },
        )

        saved_count += 1

    return {
        "long_term_memory": [
            {"content": item.value}
            for item in extraction.long_term_memory
        ],
        "memory_saved_count": saved_count,
    }
