from langchain_typesafe import Noul
from ai.schema.states import NOVAState
from ai.llm.decision import decision_model

async def jev_node(state: NOVAState):

    messages = [
        (
            "system",
            f"""
            You are NOVA's intelligent request router.

            Conversation context:
            {state.get("messages", [])}

            Decide whether external execution is required.
            """
        ),
        ("human", state["user_query"]),
    ]

    response = await decision_model.ainvoke({
        "state": messages,
        "questions": {
            "requires_execution": Noul(
                instructions="""
                Does the latest user message require
                external tool or agent execution?

                Return a high probability when:
                - External information is required.
                - Weather or web search is needed.
                - GitHub access is required.
                - Research or RAG retrieval is needed.

                Return a low probability when:
                - Existing context is sufficient.
                - The user asks general questions.
                - The user asks for explanations.
                - The user engages in casual conversation.
                """
            )
        }
    })

    probability = response.nouls["requires_execution"].noul

    decision = probability >= 0.5

    return {
        "requires_execution": decision,
        "routing_probability": probability,
    }
