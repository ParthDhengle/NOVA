from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from ai_server.agents.researcher import researcher
from ai_server.schema.states import NOVAState


async def researcher_worker_node(state: NOVAState):
    last_ai = next(m for m in reversed(state["messages"]) if isinstance(m, AIMessage))
    tool_call = last_ai.tool_calls[0]
    task = tool_call["args"].get("task", state["user_query"])

    result = await researcher.ainvoke({
        "messages": [HumanMessage(content=task)]
    })
    final_msg = result["messages"][-1].content

    return {
        "messages": [
            ToolMessage(
                tool_call_id=tool_call["id"],
                content=str(final_msg),
            )
        ]
    }