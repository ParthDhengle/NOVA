import json
from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.responses import HTMLResponse
from sqlalchemy.ext.asyncio import AsyncSession

from user_server.services import is_authenticated
from utils.database import get_db

from . import services
from .schema import MCPServerCreate, MCPServerResponse, MCPServerUpdate

mcp_router = APIRouter(prefix="/api/mcp/servers", tags=["MCP Servers"])


def _build_oauth_redirect_uri(request: Request) -> str:
    uri = str(request.url_for("mcp_oauth_callback"))
    if not uri.startswith("http://localhost") and not uri.startswith("http://127.0.0.1"):
        uri = uri.replace("http://", "https://", 1)
    return uri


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
# OAUTH CALLBACK (Browser Redirect)
# --------------------------------

@mcp_router.get("/oauth/callback", name="mcp_oauth_callback")
async def mcp_oauth_callback(
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    if error or not code or not state:
        err_msg = error or "Authorization cancelled"
        payload = json.dumps({"type": "mcp_oauth_error", "error": err_msg})
        return HTMLResponse(
            content=f"""
            <html><body><script>
              window.opener?.postMessage({payload}, '*');
              window.close();
            </script><p>Authentication failed: {err_msg}. You can close this window.</p></body></html>
            """,
            status_code=400,
        )

    try:
        server_id = await services.complete_oauth_callback(
            code=code,
            state=state,
            db=db,
        )
    except Exception as exc:
        payload = json.dumps({"type": "mcp_oauth_error", "error": str(exc)})
        return HTMLResponse(
            content=f"""
            <html><body><script>
              window.opener?.postMessage({payload}, '*');
              window.close();
            </script><p>Authentication error: {exc}</p></body></html>
            """,
            status_code=400,
        )

    payload = json.dumps({"type": "mcp_oauth_success", "server_id": server_id})
    return HTMLResponse(
        content=f"""
        <html><body><script>
          window.opener?.postMessage({payload}, '*');
          window.close();
        </script><p>Connected! You can close this window.</p></body></html>
        """
    )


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