
from typing import Annotated, TypedDict
from langgraph.graph.message import add_messages
from langchain_core.messages import BaseMessage, AnyMessage


class NOVAState(TypedDict, total=False):

    # Conversation
    messages: Annotated[list[BaseMessage], add_messages]
    user_query: str
    summary: str

    # Memory
    user_memory: list[dict]
    should_store_memory: bool
    memory_probability: float
    memory_saved_count: int

    # Routing
    requires_execution: bool
    execution_probability: float

    # Agent execution
    draft_response: str
    supervisor_messages: list[AnyMessage]


    # Final response
    final_response: str
