from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from ai_server.graph import builder
from chat_server.routers import chat_router
from mcp_server.router import mcp_router
from user_server.routers import user_router
from utils.database import langgraph_db

ALLOWED_ORIGINS = [
    "https://novaagent-by-parth.vercel.app",
    "http://localhost:3000",
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    await langgraph_db.connect()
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

# Trust reverse proxy X-Forwarded-Proto / X-Forwarded-For headers (Render/Railway/Fly/AWS)
app.add_middleware(ProxyHeadersMiddleware, trusted_hosts="*")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    origin = request.headers.get("origin", "")
    headers = (
        {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true",
        }
        if origin in ALLOWED_ORIGINS
        else {}
    )
    return JSONResponse(
        status_code=500,
        content={"detail": str(exc)},
        headers=headers,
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