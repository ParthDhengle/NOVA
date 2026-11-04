
from langgraph.config import get_stream_writer
from langchain_core.messages import AIMessage, SystemMessage, HumanMessage

from ai.prompts.final_response import ResponsePrompt
from ai.schema.states import NOVAState
from ai.llm.chat import groq_llm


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


async def response_node(state: NOVAState):
    writer = get_stream_writer()

    conversation_messages = state.get("messages", [])
    supervisor_messages = state.get("supervisor_messages", [])
    prompt = ResponsePrompt.format(
        messages=conversation_messages,
        supervisor_messages=supervisor_messages,
        user_memory=state.get("user_memory", []),
        summary=state.get("summary", ""),
        final_response=state.get("draft_response", ""),
    )
    messages = [
        SystemMessage(content=prompt),
        HumanMessage(content=state.get("user_query", "")),
    ]
    writer({
        "type": "response_started",
    })
    full_response = []
    async for chunk in groq_llm.astream(messages):
        delta = extract_text(chunk.content)
        if not delta:
            continue
        full_response.append(delta)
        writer({
            "type": "message_delta",
            "delta": delta,
        })
    final_response = "".join(full_response)
    writer({
        "type": "response_completed",
    })
    return {
        "messages": [
            AIMessage(content=final_response)
        ],
        "final_response": final_response,
    }
