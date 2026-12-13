from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from ai_server.graph import builder
from chat_server.routers import chat_router
from mcp_server.router import mcp_router
from user_server.routers import user_router
from utils.database import create_tables, langgraph_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    await create_tables()
    await langgraph_db.connect()
    await langgraph_db.setup()
    app.state.graph = builder.compile(
        checkpointer=langgraph_db.checkpointer,
        store=langgraph_db.store,
    )
    yield
    await langgraph_db.close()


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
app.include_router(mcp_router)


@app.get("/")
def home():
    return {"msg": "Welcome to NOVA Backend"}


@app.get("/health")
def health():
    return {"status": "ok"}