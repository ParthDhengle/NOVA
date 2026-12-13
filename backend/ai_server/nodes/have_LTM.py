
from langchain_typesafe import Noul

from ai_server.schema.states import NOVAState
from ai_server.llm.decision import decision_model


async def have_LTM(state: NOVAState):

    messages = [
        (
            "system",
            """
            Decide whether this conversation contains valuable
            information worth retaining in long-term memory.

            Consider:
            - Stable personal preferences.
            - Career goals and skills.
            - Important ongoing projects.
            - Durable decisions and commitments.

            Exclude:
            - Temporary requests.
            - Generic knowledge.
            - Third-party facts.
            - Repeated or irrelevant information.
            - Sensitive personal information.

            Only retain useful, durable information.
            """
        ),
        (
            "human",
            f"""
            User: {state.get("user_query", "")}

            Assistant: {state.get("final_response", "")}
            """
        ),
    ]

    response = await decision_model.ainvoke({
        "state": messages,
        "questions": {
            "should_store_memory": Noul(
                instructions="""
                Probability that this conversation contains
                durable, useful user-specific information
                worth storing in long-term memory.
                0 = no, 1 = definitely.
                """
            )
        }
    })

    probability = response.nouls[
        "should_store_memory"
    ].noul

    return {
        "should_store_memory": probability >= 0.5,
        "memory_probability": probability,
    }
