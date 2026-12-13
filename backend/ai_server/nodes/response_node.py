import json
from datetime import datetime
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langgraph.config import get_stream_writer

from ai_server.llm.chat import groq_llm
from ai_server.schema.states import NOVAState


def extract_text(content) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "".join(
            b.get("text", "")
            for b in content
            if isinstance(b, dict) and b.get("type") == "text"
        )
    return ""


def _humanize_tool_output(raw: str) -> str:
    """Strip raw MCP JSON envelopes so Groq's Harmony parser never mistakes them for tool syntax."""
    text = raw.strip()
    # Try to unpack MCP content blocks like [{'type': 'text', 'text': '...'}]
    if "[{" in text and "'text':" in text:
        try:
            prefix, json_part = text.split(": ", 1)
            parsed = json.loads(json_part.replace("'", '"'))
            if isinstance(parsed, list):
                extracted = " ".join(
                    item.get("text", "") for item in parsed if isinstance(item, dict)
                )
                if extracted:
                    return f"{prefix}: {extracted}"
        except Exception:
            pass
    return text.replace("<|", "").replace("|>", "")


async def response_node(state: NOVAState):
    writer = get_stream_writer()

    sections = [
        f"""You are NOVA, a helpful AI assistant.
Current date: {datetime.now().strftime('%Y-%m-%d (%A)')}

Write a clear, natural response in clean Markdown:
- Use **bold** for key details (amounts, dates, categories, status).
- Use bullet points with clean spacing for itemized details.
- Use Markdown tables when listing multiple rows or records.
- Leave a blank line between paragraphs and lists."""
    ]

    if state.get("summary") and state.get("use_full_history"):
        sections.append(f"Conversation summary:\n{state['summary']}")

    if state.get("user_memory"):
        mem_lines = "\n".join(
            f"- {m.get('content', m) if isinstance(m, dict) else m}"
            for m in state["user_memory"]
        )
        sections.append(f"User memory:\n{mem_lines}")

    # Include tool/worker outputs produced during this turn as plain readable lines
    recent_msgs = state.get("messages", [])
    tool_outputs = [
        _humanize_tool_output(extract_text(m.content))
        for m in recent_msgs[-6:]
        if getattr(m, "type", None) == "tool" and extract_text(m.content)
    ]
    if tool_outputs:
        sections.append(
            "Action results:\n"
            + "\n".join(f"- {line}" for line in tool_outputs)
            + "\nSummarize these results clearly for the user."
        )

    # Clean multi-turn message window (excluding internal tool-call hops & sentinel "DONE" messages)
    clean_history = []
    for m in recent_msgs[:-1]:
        m_type = getattr(m, "type", None)
        if m_type not in ("human", "ai"):
            continue
        if getattr(m, "tool_calls", None):
            continue
        text = extract_text(m.content).strip()
        if not text or text == "DONE":
            continue
        clean_history.append(m)

    window_size = 10 if state.get("use_full_history") else 4

    llm_messages = [
        SystemMessage(content="\n\n".join(sections)),
        *clean_history[-window_size:],
        HumanMessage(content=state["user_query"]),
    ]

    writer({"type": "response_started"})

    chunks: list[str] = []
    try:
        async for chunk in groq_llm.astream(llm_messages):
            delta = extract_text(chunk.content)
            if delta:
                chunks.append(delta)
                writer({"type": "message_delta", "delta": delta})
    except Exception:
        # Fallback if Groq's streaming Harmony parser throws on a partial token
        if not chunks:
            res = await groq_llm.ainvoke(llm_messages)
            fallback_text = extract_text(res.content)
            if fallback_text:
                chunks.append(fallback_text)
                writer({"type": "message_delta", "delta": fallback_text})

    final_response = "".join(chunks)
    writer({"type": "response_completed"})

    return {
        "messages": [AIMessage(content=final_response)],
        "final_response": final_response,
    }