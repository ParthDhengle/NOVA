import asyncio
from langchain_core.runnables import RunnableConfig
from langgraph.config import get_store

from ai_server.schema.states import NOVAState
from mcp_server.services import get_active_servers
from utils.database import SessionLocal


async def _fetch_ltm(user_id: str, query: str) -> list[dict]:
    store = get_store()
    memories = await store.asearch(("users", user_id), query=query, limit=5)
    return [item.value for item in memories]


async def _fetch_mcp_catalog(user_id: int) -> list[dict]:
    async with SessionLocal() as db:
        servers = await get_active_servers(user_id, db)
    return [
        {
            "id": s.id,
            "name": s.name,
            "description": s.description or "",
            "tools": s.tools or [],
        }
        for s in servers
    ]


async def build_context_node(state: NOVAState, config: RunnableConfig):
    user_id = str(config["configurable"]["user_id"])
    tasks = {}

    if state.get("needs_memory", False):
        tasks["user_memory"] = _fetch_ltm(user_id, state["user_query"])

    # Only fetch MCP server metadata if JEV routed to execution
    if state.get("requires_execution", False):
        tasks["available_mcp_servers"] = _fetch_mcp_catalog(int(user_id))

    results = {}
    if tasks:
        keys = list(tasks.keys())
        values = await asyncio.gather(*tasks.values())
        results = dict(zip(keys, values))

    return {
        "user_memory": results.get("user_memory", []),
        "available_mcp_servers": results.get("available_mcp_servers", []),
    }