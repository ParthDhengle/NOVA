
import asyncio
import json
import logging

from uuid import uuid4

from langchain_core.messages import HumanMessage

from .schemas import MessageRequest


logger = logging.getLogger(__name__)

active_runs: dict[str, dict] = {}


async def start_chat_run(
    graph,
    body: MessageRequest,
    user_id: str,
):

    chat_id = body.chat_id or str(uuid4())
    run_id = str(uuid4())

    queue = asyncio.Queue()

    active_runs[run_id] = {
        "chat_id": chat_id,
        "user_id": user_id,
        "queue": queue,
        "task": None,
        "status": "running",
    }

    config = {
        "configurable": {
            "thread_id": chat_id,
            "user_id": user_id,
        }
    }

    initial_state = {
        "messages": [
            HumanMessage(content=body.message)
        ],
        "user_query": body.message,
    }

    async def execute_graph():

        try:

            async for chunk in graph.astream(
                initial_state,
                config=config,
                stream_mode=["updates", "custom"],
                version="v2",
            ):

                event_type = chunk["type"]

                # ---------------------------------
                # CUSTOM EVENTS
                # ---------------------------------

                if event_type == "custom":

                    event = chunk["data"]

                    await queue.put({
                        **event,
                        "run_id": run_id,
                    })

                # ---------------------------------
                # NODE UPDATES
                # ---------------------------------

                elif event_type == "updates":

                    for node_name in chunk["data"]:

                        await queue.put({
                            "type": "node_completed",
                            "node": node_name,
                            "run_id": run_id,
                        })

            await queue.put({
                "type": "run_complete",
                "run_id": run_id,
            })

            active_runs[run_id]["status"] = "completed"

        except asyncio.CancelledError:

            active_runs[run_id]["status"] = "cancelled"

            await queue.put({
                "type": "run_cancelled",
                "run_id": run_id,
            })

            raise

        except Exception:

            logger.exception(
                "NOVA execution failed. run_id=%s",
                run_id,
            )

            active_runs[run_id]["status"] = "failed"

            await queue.put({
                "type": "error",
                "run_id": run_id,
                "message": "The agent execution failed.",
            })

        finally:

            await queue.put(None)

    task = asyncio.create_task(execute_graph())

    active_runs[run_id]["task"] = task

    return {
        "chat_id": chat_id,
        "run_id": run_id,
    }


def get_active_run(
    run_id: str,
    chat_id: str,
    user_id: str,
):

    run = active_runs.get(run_id)

    if (
        not run
        or run["user_id"] != user_id
        or run["chat_id"] != chat_id
    ):
        return None

    return run


async def stream_chat_run(run_id: str, run: dict):

    queue = run["queue"]

    while True:

        event = await queue.get()

        if event is None:

            active_runs.pop(run_id, None)

            break

        yield f"data: {json.dumps(event)}\n\n"
