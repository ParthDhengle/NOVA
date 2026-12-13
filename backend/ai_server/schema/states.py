from typing import Annotated, TypedDict
from langgraph.graph.message import add_messages
from langchain_core.messages import AnyMessage, BaseMessage


class NOVAState(TypedDict, total=False):
    # Conversation
    messages: Annotated[list[BaseMessage], add_messages]
    user_query: str
    summary: str

    # JEV Dynamic Routing & Context Flags
    requires_execution: bool
    routing_probability: float
    needs_memory: bool
    use_full_history: bool

    # Dynamically Loaded Context
    user_memory: list[dict]
    available_mcp_servers: list[dict]

    # Supervisor Loop Control
    supervisor_steps: int

    # Final Response
    final_response: str