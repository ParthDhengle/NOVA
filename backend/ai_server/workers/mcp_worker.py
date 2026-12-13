from datetime import datetime
from typing import Any
from langchain_core.messages import AIMessage, ToolMessage
from langchain_core.runnables import RunnableConfig
from langchain_mcp_adapters.client import MultiServerMCPClient
from langgraph.config import get_stream_writer
from langgraph.types import interrupt
from pydantic import BaseModel, Field

from ai_server.agents.mcp_agent import _wrap_mcp_tool, build_server_connection
from ai_server.llm.chat import groq_llm
from ai_server.schema.states import NOVAState
from mcp_server.services import get_active_servers
from utils.database import SessionLocal


class ServerChoice(BaseModel):
    server_id: str | None = Field(
        default=None,
        description="ID of the best MCP server for the task, or null.",
    )
    reason: str = Field(default="")


class ToolPlan(BaseModel):
    tool_name: str | None = Field(
        default=None,
        description="Exact name of the MCP tool to run, or null if critical required fields are missing.",
    )
    arguments: dict[str, Any] = Field(
        default_factory=dict,
        description="Flat key-value dictionary of parameter names to values (NEVER wrap in 'properties' or 'type').",
    )
    human_summary: str = Field(
        default="",
        description="Clear 1-sentence summary of the action shown in the user approval prompt.",
    )
    clarification_question: str | None = Field(
        default=None,
        description="Only set if critical required arguments cannot be reasonably inferred from the user's message.",
    )


def _format_tool_schema(tool: Any) -> str:
    """Format tool parameters cleanly without leaking JSON-schema wrapper keys ('properties', 'type')."""
    schema = getattr(tool, "args_schema", None) or {}
    if isinstance(schema, type) and hasattr(schema, "model_json_schema"):
        schema = schema.model_json_schema()

    props = schema.get("properties", {}) if isinstance(schema, dict) else {}
    required = set(schema.get("required", [])) if isinstance(schema, dict) else set()

    if not props:
        return f"- {tool.name}: {tool.description} | parameters: {{}}"

    params = []
    for param_name, meta in props.items():
        ptype = meta.get("type", "any") if isinstance(meta, dict) else "any"
        req_tag = "required" if param_name in required else "optional"
        params.append(f"{param_name} ({ptype}, {req_tag})")

    return f"- {tool.name}: {tool.description} | parameters: {', '.join(params)}"


def _normalize_arguments(raw_args: dict[str, Any]) -> dict[str, Any]:
    """Unwrap accidental JSON-schema envelopes if the LLM nested args under 'properties'."""
    if not isinstance(raw_args, dict):
        return {}
    if "properties" in raw_args and isinstance(raw_args["properties"], dict):
        return dict(raw_args["properties"])
    return {
        k: v
        for k, v in raw_args.items()
        if k not in {"$schema", "type", "required", "additionalProperties"}
    }


async def mcp_worker_node(state: NOVAState, config: RunnableConfig):
    writer = get_stream_writer()
    last_ai = next(m for m in reversed(state["messages"]) if isinstance(m, AIMessage))
    tool_call = last_ai.tool_calls[0]
    tool_name_called = tool_call.get("name") or "delegate_to_mcp"
    task = tool_call["args"].get("task", state["user_query"])
    user_id = int(config["configurable"]["user_id"])

    # 1. Fetch active servers from Postgres
    async with SessionLocal() as db:
        servers = await get_active_servers(user_id, db)

    if not servers:
        return {
            "messages": [
                ToolMessage(
                    name=tool_name_called,
                    tool_call_id=tool_call["id"],
                    content="No active MCP servers are connected.",
                )
            ]
        }

    # 2. Select the single best MCP server for this task
    catalog = "\n".join(
        f"- id={s.id} | name={s.name} | desc={s.description or ''} | tools={s.tools}"
        for s in servers
    )
    choice = await groq_llm.with_structured_output(
        ServerChoice, method="json_mode"
    ).ainvoke([
        (
            "system",
            "Select the single best MCP server for this task and respond strictly in JSON "
            'matching {"server_id": string | null, "reason": string}:\n'
            f"{catalog}",
        ),
        ("human", task),
    ])

    server = next((s for s in servers if s.id == choice.server_id), None)
    if not server:
        return {
            "messages": [
                ToolMessage(
                    name=tool_name_called,
                    tool_call_id=tool_call["id"],
                    content="No connected MCP server matched the request.",
                )
            ]
        }

    # 3. Connect ONLY to that 1 selected server & fetch its tools
    conn = await build_server_connection(server)
    if not conn:
        return {
            "messages": [
                ToolMessage(
                    name=tool_name_called,
                    tool_call_id=tool_call["id"],
                    content=f"MCP server '{server.name}' requires authentication.",
                )
            ]
        }

    client = MultiServerMCPClient(
        connections={server.name: conn},
        tool_name_prefix=False,
    )
    raw_tools = await client.get_tools()
    tools_map = {t.name: _wrap_mcp_tool(t) for t in raw_tools}

    # 4. Plan exact tool + flat JSON arguments
    today = datetime.now().strftime("%Y-%m-%d")
    schemas = "\n".join(_format_tool_schema(t) for t in raw_tools)
    plan = await groq_llm.with_structured_output(
        ToolPlan, method="json_mode"
    ).ainvoke([
        (
            "system",
            f"""Today is {today}.
Select the tool and flat key-value arguments from '{server.name}':
{schemas}

Rules:
- ALWAYS infer reasonable values from the user's message instead of refusing.
- `arguments` MUST be a flat dictionary mapping parameter names directly to values (e.g. {{"date": "{today}", "amount": 103, "category": "Food", "subcategory": "Fast Food", "note": "Burger"}}). NEVER include "properties", "required", or "type" keys inside `arguments`.
- Only leave `tool_name` null and set `clarification_question` if a critical identifier (like a recipient email address or record ID) is completely missing and impossible to infer.
- Respond strictly as a JSON object matching:
  {{"tool_name": string | null, "arguments": object, "human_summary": string, "clarification_question": string | null}}""",
        ),
        ("human", task),
    ])

    if plan.clarification_question or not plan.tool_name:
        return {
            "messages": [
                ToolMessage(
                    name=tool_name_called,
                    tool_call_id=tool_call["id"],
                    content=plan.clarification_question
                    or "Missing required details to run the tool. Ask the user for clarification.",
                )
            ]
        }

    target_tool = tools_map.get(plan.tool_name)
    if not target_tool:
        return {
            "messages": [
                ToolMessage(
                    name=tool_name_called,
                    tool_call_id=tool_call["id"],
                    content=f"Tool '{plan.tool_name}' was not found on {server.name}.",
                )
            ]
        }

    clean_args = _normalize_arguments(plan.arguments)

    # 5. ALWAYS require human verification before executing ANY MCP tool call
    decision = interrupt({
        "type": "human_approval_required",
        "approval": {
            "id": tool_call["id"],
            "title": f"Run {target_tool.name} on {server.name}",
            "description": plan.human_summary
            or f"Execute {target_tool.name} on {server.name} with the provided parameters.",
            "action": target_tool.name,
            "arguments": clean_args,
        },
    })

    if not decision or not decision.get("approved"):
        return {
            "messages": [
                ToolMessage(
                    name=tool_name_called,
                    tool_call_id=tool_call["id"],
                    content=f"User cancelled executing '{target_tool.name}'.",
                )
            ]
        }

    final_args = _normalize_arguments(decision.get("arguments") or clean_args)

    # 6. Execute tool and return ToolMessage to supervisor
    result = await target_tool.ainvoke(final_args)
    return {
        "messages": [
            ToolMessage(
                name=tool_name_called,
                tool_call_id=tool_call["id"],
                content=f"[{server.name} -> {target_tool.name}]: {result}",
            )
        ]
    }