from langgraph.graph import END, START, StateGraph
from langgraph.prebuilt import ToolNode

from ai_server.nodes.context_builder import build_context_node
from ai_server.nodes.mode_decision import jev_node
from ai_server.nodes.response_node import response_node
from ai_server.nodes.supervisor import route_supervisor, supervisor_node
from ai_server.schema.states import NOVAState
from ai_server.tools.toollist import DIRECT_SUPERVISOR_TOOLS
from ai_server.workers.mcp_worker import mcp_worker_node
from ai_server.workers.researcher_worker import researcher_worker_node

builder = StateGraph(NOVAState)

builder.add_node("jev", jev_node)
builder.add_node("build_context", build_context_node)
builder.add_node("supervisor", supervisor_node)
builder.add_node("direct_tools", ToolNode(DIRECT_SUPERVISOR_TOOLS))
builder.add_node("mcp_worker", mcp_worker_node)
builder.add_node("researcher_worker", researcher_worker_node)
builder.add_node("response", response_node)

builder.add_edge(START, "jev")
builder.add_edge("jev", "build_context")

builder.add_conditional_edges(
    "build_context",
    lambda state: "supervisor" if state.get("requires_execution", False) else "response",
    {
        "supervisor": "supervisor",
        "response": "response",
    },
)

builder.add_conditional_edges(
    "supervisor",
    route_supervisor,
    {
        "direct_tools": "direct_tools",
        "mcp_worker": "mcp_worker",
        "researcher_worker": "researcher_worker",
        "response": "response",
    },
)

builder.add_edge("direct_tools", "supervisor")
builder.add_edge("mcp_worker", "supervisor")
builder.add_edge("researcher_worker", "supervisor")
builder.add_edge("response", END)