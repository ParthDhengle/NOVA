
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from utils.database import langgraph_db, create_tables

from ai.graph.graph import builder

from user_server.routers import user_router
from chat_server.routers import chat_router


@asynccontextmanager
async def lifespan(app: FastAPI):

    print("[STARTUP] Starting NOVA backend...", flush=True)

    print("[STARTUP] Creating tables...", flush=True)
    await create_tables()
    print("[STARTUP] Tables created successfully", flush=True)

    print("[STARTUP] Connecting LangGraph database...", flush=True)
    await langgraph_db.connect()
    print("[STARTUP] LangGraph database connected", flush=True)

    print("[STARTUP] Setting up LangGraph database...", flush=True)
    await langgraph_db.setup()
    print("[STARTUP] LangGraph database setup completed", flush=True)

    print("[STARTUP] Compiling graph...", flush=True)
    app.state.graph = builder.compile(
        checkpointer=langgraph_db.checkpointer,
        store=langgraph_db.store,
    )
    print("[STARTUP] Graph compiled successfully", flush=True)

    print("[STARTUP] NOVA backend is ready", flush=True)

    yield

    print("[SHUTDOWN] Closing LangGraph database...", flush=True)
    await langgraph_db.close()
    print("[SHUTDOWN] Database connection closed", flush=True)


app = FastAPI(
    title="NOVA Backend",
    lifespan=lifespan,
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://novaagent-by-parth.vercel.app",
        "http://localhost:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(user_router)
app.include_router(chat_router)


@app.get("/")
def home():
    return {
        "msg": "Welcome to NOVA Backend"
    }


@app.get("/health")
def health():
    return {
        "status": "ok"
    }
