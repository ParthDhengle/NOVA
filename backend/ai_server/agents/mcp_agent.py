import json
import logging
import re
from datetime import datetime, timedelta, timezone

import httpx
from langchain.agents import create_agent
from langchain_core.tools import StructuredTool
from langchain_mcp_adapters.client import MultiServerMCPClient
from langgraph.config import get_stream_writer

from ai_server.llm.chat import groq_llm
from mcp_server.models import MCPAuthType, MCPServerModel
from mcp_server.services import decrypt_secret, encrypt_secret
from utils.database import SessionLocal

logger = logging.getLogger(__name__)

mcp_prompt_template = """
You execute tools exposed by the user's connected MCP servers.
Current date: {current_date}

Rules:
- You MUST call the appropriate tool to fulfill the user's request.
- When the user asks to list, check, or view data (e.g., "list expenses"), call the corresponding list/get tool immediately.
- When the user asks to add, create, update, or delete data, call the corresponding write tool immediately.
- Never claim an action succeeded without actually invoking the tool first.
- Return the actual tool result clearly.
"""


def _normalize_tool_output(result) -> str:
    """Ensures tool output is always a non-empty string for Groq/OpenAI tool messages."""
    if result is None:
        return "Success (no output returned)."

    if isinstance(result, str):
        return result if result.strip() else "Success (empty response)."

    if isinstance(result, list):
        parts = []
        for item in result:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict) and "text" in item:
                parts.append(str(item["text"]))
            else:
                parts.append(json.dumps(item, default=str))
        text = "\n".join(p for p in parts if p)
        return text if text.strip() else "Success (no output returned)."

    if isinstance(result, dict):
        return json.dumps(result, default=str)

    return str(result) or "Success."


def _wrap_mcp_tool(tool: StructuredTool) -> StructuredTool:
    """Wraps an MCP tool so its return value is a valid string and emits UI activity events."""
    orig_coroutine = tool.coroutine
    orig_func = tool.func

    async def safe_acoroutine(*args, **kwargs):
        writer = get_stream_writer()
        writer({"type": "tool_start", "tool": tool.name})
        try:
            if orig_coroutine is not None:
                res = await orig_coroutine(*args, **kwargs)
            elif orig_func is not None:
                res = orig_func(*args, **kwargs)
            else:
                res = None
            output = _normalize_tool_output(res)
            writer({"type": "tool_end", "tool": tool.name})
            return output
        except Exception as exc:
            writer({"type": "error", "message": f"Tool {tool.name} failed: {exc}"})
            raise

    return StructuredTool(
        name=tool.name,
        description=tool.description,
        args_schema=tool.args_schema,
        coroutine=safe_acoroutine,
        response_format="content",
    )


def create_mcp_agent(mcp_tools):
    if not mcp_tools:
        return None

    current_date = datetime.now().strftime("%Y-%m-%d (%A)")

    return create_agent(
        model=groq_llm,
        tools=mcp_tools,
        name="mcp_agent",
        system_prompt=mcp_prompt_template.format(current_date=current_date),
    )


async def get_valid_oauth_token(server: MCPServerModel) -> str | None:
    if not server.oauth_access_token:
        return None

    access_token = decrypt_secret(server.oauth_access_token)
    now = datetime.now(timezone.utc)

    if server.oauth_expires_at:
        expires_at = (
            server.oauth_expires_at
            if server.oauth_expires_at.tzinfo
            else server.oauth_expires_at.replace(tzinfo=timezone.utc)
        )
        if expires_at > now + timedelta(seconds=60):
            return access_token

    if not server.oauth_refresh_token or not server.oauth_token_endpoint:
        return None

    refresh_token = decrypt_secret(server.oauth_refresh_token)
    payload = {
        "grant_type": "refresh_token",
        "refresh_token": refresh_token,
        "client_id": server.oauth_client_id,
    }
    if server.oauth_client_secret:
        payload["client_secret"] = decrypt_secret(server.oauth_client_secret)

    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.post(server.oauth_token_endpoint, data=payload)
        if resp.status_code != 200:
            logger.warning(
                "OAuth refresh failed for server_id=%s: %s",
                server.id,
                resp.text,
            )
            return None

        tokens = resp.json()
        new_access = tokens["access_token"]
        expires_in = tokens.get("expires_in", 3600)

        async with SessionLocal() as db:
            db_server = await db.get(MCPServerModel, server.id)
            if db_server:
                db_server.oauth_access_token = encrypt_secret(new_access)
                if tokens.get("refresh_token"):
                    db_server.oauth_refresh_token = encrypt_secret(
                        tokens["refresh_token"]
                    )
                db_server.oauth_expires_at = now + timedelta(seconds=expires_in)
                await db.commit()

        return new_access


async def build_server_connection(server: MCPServerModel) -> dict | None:
    headers = {}

    if server.auth_type == MCPAuthType.APIKEY:
        if not server.api_key:
            return None
        headers["Authorization"] = f"Bearer {decrypt_secret(server.api_key)}"

    elif server.auth_type == MCPAuthType.OAUTH:
        token = await get_valid_oauth_token(server)
        if not token:
            logger.warning(
                "Server %s requires OAuth authorization before use.",
                server.name,
            )
            return None
        headers["Authorization"] = f"Bearer {token}"

    return {
        "transport": "streamable_http",
        "url": server.server_url,
        "headers": headers,
    }


async def load_mcp_tools(servers: list[MCPServerModel]):
    all_tools = []

    for server in servers:
        if not server.is_active:
            continue

        conn = await build_server_connection(server)
        if not conn:
            continue

        # Clean human-readable prefix instead of a 36-char UUID
        clean_prefix = re.sub(r"[^a-zA-Z0-9_]", "_", server.name.lower()).strip("_") or "mcp"

        try:
            client = MultiServerMCPClient(
                connections={clean_prefix: conn},
                tool_name_prefix=True,
            )
            raw_tools = await client.get_tools()
            all_tools.extend(_wrap_mcp_tool(t) for t in raw_tools)
        except Exception as exc:
            logger.error(
                "Failed to load MCP tools from '%s' (%s): %s",
                server.name,
                server.server_url,
                exc,
            )

    return all_tools