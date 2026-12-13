from langchain_core.runnables import RunnableConfig
from langchain_typesafe import Noul

from ai_server.llm.decision import decision_model
from ai_server.schema.states import NOVAState
from mcp_server.services import get_active_servers
from utils.database import SessionLocal


async def jev_node(state: NOVAState, config: RunnableConfig):
    user_id = int(config["configurable"]["user_id"])

    # Lightweight DB read only (no HTTP MCP connections)
    async with SessionLocal() as db:
        servers = await get_active_servers(user_id, db)

    mcp_names = ", ".join(s.name for s in servers) if servers else "None"

    messages = [
        (
            "system",
            f"""You are NOVA's intelligent request router.
Connected MCP integrations: {mcp_names}
Recent messages: {state.get("messages", [])[-4:]}""",
        ),
        ("human", state["user_query"]),
    ]

    response = await decision_model.ainvoke({
        "state": messages,
        "questions": {
            "requires_execution": Noul(
                instructions=f"""
                Probability that the user's request requires external tool execution,
                web search, deep research, or connected MCP servers ({mcp_names}).
                Return high (>= 0.5) for live facts, web search, research, or any MCP server action.
                Return low (< 0.5) for coding, math, writing, explanations, or casual chat.
                """
            ),
            "needs_memory": Noul(
                instructions="""
                Probability that answering requires the user's personal long-term memory
                (preferences, personal profile, past projects, or prior facts about the user).
                """
            ),
            "use_full_history": Noul(
                instructions="""
                Probability that this request depends heavily on earlier conversation history
                rather than being self-contained.
                """
            ),
        },
    })

    exec_prob = response.nouls["requires_execution"].noul
    mem_prob = response.nouls["needs_memory"].noul
    hist_prob = response.nouls["use_full_history"].noul

    return {
        "requires_execution": exec_prob >= 0.5,
        "routing_probability": exec_prob,
        "needs_memory": mem_prob >= 0.5,
        "use_full_history": hist_prob >= 0.5,
        "supervisor_steps": 0,
    }