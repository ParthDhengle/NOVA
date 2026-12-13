from urllib.parse import urlencode
from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from user_server.services import is_authenticated
from utils.database import get_db

from . import services
from .schema import MCPServerCreate, MCPServerResponse, MCPServerUpdate

mcp_router = APIRouter(prefix="/api/mcp/servers", tags=["MCP Servers"])

PROD_FRONTEND_CONNECTORS_URL = "https://novaagent-by-parth.vercel.app/connectors"
LOCAL_FRONTEND_CONNECTORS_URL = "http://localhost:3000/connectors"


def _build_oauth_redirect_uri(request: Request) -> str:
    uri = str(request.url_for("mcp_oauth_callback"))
    if not uri.startswith("http://localhost") and not uri.startswith("http://127.0.0.1"):
        uri = uri.replace("http://", "https://", 1)
    return uri


def _get_frontend_connectors_url(request: Request) -> str:
    base = str(request.base_url)
    if "localhost" in base or "127.0.0.1" in base:
        return LOCAL_FRONTEND_CONNECTORS_URL
    return PROD_FRONTEND_CONNECTORS_URL


# --------------------------------
# CREATE MCP SERVER
# --------------------------------

@mcp_router.post(
    "/",
    status_code=status.HTTP_201_CREATED,
    response_model=MCPServerResponse,
)
async def create_mcp_server(
    body: MCPServerCreate,
    request: Request,
    current_user=Depends(is_authenticated),
    db: AsyncSession = Depends(get_db),
):
    redirect_uri = _build_oauth_redirect_uri(request)
    return await services.create_server(
        body=body,
        user_id=current_user.id,
        redirect_uri=redirect_uri,
        db=db,
    )


# --------------------------------
# LIST MCP SERVERS
# --------------------------------

@mcp_router.get("/", response_model=list[MCPServerResponse])
async def list_mcp_servers(
    current_user=Depends(is_authenticated),
    db: AsyncSession = Depends(get_db),
):
    return await services.list_servers(
        user_id=current_user.id,
        db=db,
    )


# --------------------------------
# OAUTH CALLBACK (Full-Page Redirect)
# --------------------------------

@mcp_router.get("/oauth/callback", name="mcp_oauth_callback")
async def mcp_oauth_callback(
    request: Request,
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    frontend_url = _get_frontend_connectors_url(request)

    if error or not code or not state:
        qs = urlencode({"oauth_error": error or "Authorization cancelled"})
        return RedirectResponse(url=f"{frontend_url}?{qs}", status_code=302)

    try:
        server_id = await services.complete_oauth_callback(
            code=code,
            state=state,
            db=db,
        )
    except Exception as exc:
        qs = urlencode({"oauth_error": str(exc)})
        return RedirectResponse(url=f"{frontend_url}?{qs}", status_code=302)

    qs = urlencode({"oauth_success": server_id})
    return RedirectResponse(url=f"{frontend_url}?{qs}", status_code=302)


# --------------------------------
# CONNECT MCP SERVER
# --------------------------------

@mcp_router.post("/{server_id}/connect", response_model=MCPServerResponse)
async def connect_mcp_server(
    server_id: str,
    request: Request,
    current_user=Depends(is_authenticated),
    db: AsyncSession = Depends(get_db),
):
    redirect_uri = _build_oauth_redirect_uri(request)
    return await services.connect_server(
        server_id=server_id,
        user_id=current_user.id,
        redirect_uri=redirect_uri,
        db=db,
    )


# --------------------------------
# DISCONNECT MCP SERVER
# --------------------------------

@mcp_router.post("/{server_id}/disconnect", response_model=MCPServerResponse)
async def disconnect_mcp_server(
    server_id: str,
    current_user=Depends(is_authenticated),
    db: AsyncSession = Depends(get_db),
):
    return await services.disconnect_server(
        server_id=server_id,
        user_id=current_user.id,
        db=db,
    )


# --------------------------------
# UPDATE MCP SERVER
# --------------------------------

@mcp_router.patch("/{server_id}", response_model=MCPServerResponse)
async def update_mcp_server(
    server_id: str,
    body: MCPServerUpdate,
    current_user=Depends(is_authenticated),
    db: AsyncSession = Depends(get_db),
):
    return await services.update_server(
        server_id=server_id,
        user_id=current_user.id,
        body=body,
        db=db,
    )


# --------------------------------
# DELETE MCP SERVER
# --------------------------------

@mcp_router.delete("/{server_id}")
async def delete_mcp_server(
    server_id: str,
    current_user=Depends(is_authenticated),
    db: AsyncSession = Depends(get_db),
):
    await services.delete_server(
        server_id=server_id,
        user_id=current_user.id,
        db=db,
    )
    return {"message": "MCP server deleted successfully"}