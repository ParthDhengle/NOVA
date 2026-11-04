import logging

from langgraph.config import get_stream_writer
from langchain_core.messages import SystemMessage, AIMessage

from langgraph_supervisor import create_supervisor

from ai.llm.chat import groq_llm
from ai.prompts.supervisor import (
    SuperPrompt,
    SupervisorInstructions,
)
from ai.agents.agentlist import agents
from ai.schema.states import NOVAState


logger = logging.getLogger(__name__)


supervisor = create_supervisor(
    agents=agents,
    model=groq_llm,
    prompt=SupervisorInstructions,
)

supervisor_graph = supervisor.compile()


def get_agent_id(namespace, node_name=None):
    if namespace:
        return namespace[0].split(":")[0]

    return "supervisor"


def extract_text(content):
    if isinstance(content, str):
        return content

    if isinstance(content, list):
        return "".join(
            block.get("text", "")
            for block in content
            if isinstance(block, dict)
            and block.get("type") == "text"
        )

    return ""


def get_message_content(message):
    if isinstance(message, dict):
        return extract_text(message.get("content", ""))

    return extract_text(getattr(message, "content", ""))


def is_ai_message(message):
    if isinstance(message, AIMessage):
        return True

    if isinstance(message, dict):
        return message.get("type") == "ai" or message.get("role") == "assistant"

    return False


async def supervisor_node(state: NOVAState):

    writer = get_stream_writer()

    context_message = SystemMessage(
        content=SuperPrompt.format(
            user_query=state.get("user_query", ""),
            user_memory=state.get("user_memory", []),
            summary=state.get("summary", ""),
        )
    )

    messages = [
        context_message,
        *state.get("messages", []),
    ]

    writer({
        "type": "supervisor_started",
    })

    # Root-level final state
    root_final_state = None

    # Fallback if the root values event is unavailable
    root_update_messages = []

    # Keep the latest nested state only as a last-resort diagnostic fallback
    nested_final_state = None

    async for chunk in supervisor_graph.astream(
        {"messages": messages},
        stream_mode=[
            "messages",
            "updates",
            "custom",
            "values",
        ],
        subgraphs=True,
        version="v2",
    ):

        event_type = chunk["type"]
        namespace = chunk.get("ns", ())

        agent_id = get_agent_id(namespace)

        # ---------------------------------
        # 1. LLM TOKEN STREAMING
        # ---------------------------------

        if event_type == "messages":

            message_chunk, metadata = chunk["data"]

            node_name = metadata.get(
                "langgraph_node",
                "unknown",
            )

            delta = extract_text(message_chunk.content)

            if delta:
                writer({
                    "type": "agent_token",
                    "agent_id": agent_id,
                    "node": node_name,
                    "delta": delta,
                })

        # ---------------------------------
        # 2. NODE UPDATES
        # ---------------------------------

        elif event_type == "updates":

            updates = chunk["data"]

            for node_name, node_update in updates.items():

                writer({
                    "type": "agent_node_completed",
                    "agent_id": agent_id,
                    "node": node_name,
                })

                # Collect root-level message updates as fallback.
                if not namespace and isinstance(node_update, dict):

                    updated_messages = node_update.get("messages", [])

                    if isinstance(updated_messages, list):
                        root_update_messages.extend(updated_messages)

        # ---------------------------------
        # 3. CUSTOM AGENT EVENTS
        # ---------------------------------

        elif event_type == "custom":

            writer({
                "type": "agent_custom_event",
                "agent_id": agent_id,
                "event": chunk["data"],
            })

        # ---------------------------------
        # 4. CAPTURE GRAPH VALUES
        # ---------------------------------

        elif event_type == "values":

            current_state = chunk["data"]

            if (
                isinstance(current_state, dict)
                and current_state.get("messages")
            ):

                if not namespace:
                    root_final_state = current_state
                else:
                    nested_final_state = current_state

    # ---------------------------------
    # 5. RESOLVE FINAL STATE
    # ---------------------------------

    final_state = root_final_state

    if not final_state and root_update_messages:
        final_state = {
            "messages": root_update_messages,
        }

    if not final_state:
        final_state = nested_final_state

    if not final_state:
        logger.error(
            "Supervisor returned no state. "
            "Root values: %s | Root updates: %s | Nested values: %s",
            root_final_state is not None,
            len(root_update_messages),
            nested_final_state is not None,
        )

        raise ValueError("Supervisor returned no final state")

    final_messages = final_state.get("messages", [])
    supervisor_messages = final_messages[len(messages):]
    # ---------------------------------
    # 6. EXTRACT FINAL AI RESPONSE
    # ---------------------------------

    final_agent_response = next(
        (
            message
            for message in reversed(final_messages)
            if is_ai_message(message)
            and get_message_content(message).strip()
        ),
        None,
    )

    if not final_agent_response:

        logger.error(
            "Supervisor produced no AI response. Messages: %s",
            [
                {
                    "type": getattr(message, "type", None),
                    "content": get_message_content(message)[:150],
                }
                for message in final_messages
            ],
        )

        raise ValueError("Supervisor returned no agent response")

    final_response = get_message_content(final_agent_response)

    writer({
        "type": "supervisor_completed",
    })

    logger.info(
        "Supervisor completed successfully. Response length: %s",
        len(final_response),
    )

    return {
        "draft_response": final_response,
        "supervisor_messages": supervisor_messages,
    }