from datetime import datetime
from langchain_core.messages import AIMessage, BaseMessage, SystemMessage, ToolMessage
from langchain_core.tools import tool
from pydantic import BaseModel, Field

from ai_server.llm.chat import groq_llm
from ai_server.schema.states import NOVAState
from ai_server.tools.toollist import DIRECT_SUPERVISOR_TOOLS


class DelegateTask(BaseModel):
    task: str = Field(description="Specific instruction for the specialist worker.")


@tool("delegate_to_mcp", args_schema=DelegateTask)
def delegate_to_mcp(task: str) -> str:
    """Execute an action or fetch data using the user's connected external MCP servers."""
    return task


@tool("delegate_to_researcher", args_schema=DelegateTask)
def delegate_to_researcher(task: str) -> str:
    """Perform deep multi-step research and source synthesis."""
    return task


SUPERVISOR_TOOLS = [
    *DIRECT_SUPERVISOR_TOOLS,
    delegate_to_mcp,
    delegate_to_researcher,
]


def _sanitize_history(messages: list[BaseMessage], limit: int = 8) -> list[BaseMessage]:
    """Slice recent history without leaving orphaned ToolMessages or nameless tool entries."""
    window = list(messages[-limit:])
    # Drop leading ToolMessages if the slice cut off their parent AIMessage
    while window and isinstance(window[0], ToolMessage):
        window.pop(0)

    # Build a lookup of tool_call_id -> tool_name from AIMessages
    call_names: dict[str, str] = {}
    for msg in window:
        if isinstance(msg, AIMessage) and msg.tool_calls:
            for tc in msg.tool_calls:
                if tc.get("id") and tc.get("name"):
                    call_names[tc["id"]] = tc["name"]

    # Ensure every ToolMessage has a non-empty `name` (required by Groq Harmony template)
    sanitized: list[BaseMessage] = []
    for msg in window:
        if isinstance(msg, ToolMessage) and not msg.name:
            resolved_name = call_names.get(msg.tool_call_id, "delegate_to_mcp")
            sanitized.append(
                ToolMessage(
                    name=resolved_name,
                    tool_call_id=msg.tool_call_id,
                    content=msg.content,
                )
            )
        else:
            sanitized.append(msg)
    return sanitized


async def supervisor_node(state: NOVAState):
    if state.get("supervisor_steps", 0) >= 5:
        return {}

    servers = state.get("available_mcp_servers", [])
    mcp_summary = (
        "\n".join(
            f"  - {s['name']}: {s['description']} (tools: {s['tools']})"
            for s in servers
        )
        if servers
        else "  None connected"
    )

    system_msg = SystemMessage(
        content=f"""You are NOVA's execution supervisor. Current date: {datetime.now().strftime('%Y-%m-%d')}.

Connected MCP Servers:
{mcp_summary}

Rules:
- For quick current-time facts, call `web_search` directly.
- For any task involving a connected MCP server, call `delegate_to_mcp`.
- For deep multi-source research, call `delegate_to_researcher`.
- Check tool results carefully. If the user's request is satisfied, DO NOT call any more tools—reply with "DONE" so the response node can stream the final answer."""
    )

    recent_messages = _sanitize_history(state.get("messages", []), limit=8)
    llm_with_tools = groq_llm.bind_tools(SUPERVISOR_TOOLS)
    ai_msg: AIMessage = await llm_with_tools.ainvoke([system_msg, *recent_messages])

    return {
        "messages": [ai_msg],
        "supervisor_steps": state.get("supervisor_steps", 0) + 1,
    }


def route_supervisor(state: NOVAState) -> str:
    last_msg = state["messages"][-1]
    if not isinstance(last_msg, AIMessage) or not last_msg.tool_calls:
        return "response"

    tool_name = last_msg.tool_calls[0]["name"]
    if tool_name == "delegate_to_mcp":
        return "mcp_worker"
    if tool_name == "delegate_to_researcher":
        return "researcher_worker"
    return "direct_tools"