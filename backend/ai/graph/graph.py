
from langgraph.graph import StateGraph, START, END

from ai.schema.states import NOVAState

from ai.context.long_term_memory import (
    load_user_memory,
    save_long_term_memory,
)

from ai.context.short_term_memory import (
    manage_short_term_memory,
)

from .nodes.mode_decision import jev_node
from .nodes.supervisor import supervisor_node
from .nodes.response_node import response_node
from .nodes.have_LTM import have_LTM


builder = StateGraph(NOVAState)


# ---------------------------------
# ROUTING
# ---------------------------------

def route_after_jev(state: NOVAState):

    return (
        "supervisor"
        if state.get("requires_execution", False)
        else "response"
    )


# ---------------------------------
# MEMORY ROUTING
# ---------------------------------

def route_after_memory_decision(state: NOVAState):

    return (
        "store_ltm"
        if state.get("should_store_memory", False)
        else "manage_stm"
    )


# ---------------------------------
# NODES
# ---------------------------------

builder.add_node("load_memory", load_user_memory)

builder.add_node("jev", jev_node)

builder.add_node("supervisor", supervisor_node)

builder.add_node("response", response_node)

builder.add_node("memory_decision", have_LTM)

builder.add_node("store_ltm", save_long_term_memory)

builder.add_node("manage_stm", manage_short_term_memory)


# ---------------------------------
# EDGES
# ---------------------------------

builder.add_edge(START, "load_memory")

builder.add_edge("load_memory", "jev")


builder.add_conditional_edges(
    "jev",
    route_after_jev,
    {
        "supervisor": "supervisor",
        "response": "response",
    }
)


builder.add_edge("supervisor", "response")


builder.add_edge("response", "memory_decision")


builder.add_conditional_edges(
    "memory_decision",
    route_after_memory_decision,
    {
        "store_ltm": "store_ltm",
        "manage_stm": "manage_stm",
    }
)


builder.add_edge("store_ltm", "manage_stm")

builder.add_edge("manage_stm", END)
