import base64
import hashlib
import logging
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode, urlparse

import httpx
import jwt
from cryptography.fernet import Fernet
from fastapi import HTTPException
from langchain_mcp_adapters.client import MultiServerMCPClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from utils.config import settings
from .models import MCPAuthType, MCPServerModel
from .schema import MCPServerCreate, MCPServerResponse, MCPServerUpdate

logger = logging.getLogger(__name__)


def _get_cipher() -> Fernet:
    return Fernet(settings.MCP_ENCRYPTION_KEY.encode())


def encrypt_secret(plain: str) -> str:
    return _get_cipher().encrypt(plain.encode()).decode()


def decrypt_secret(token: str) -> str:
    return _get_cipher().decrypt(token.encode()).decode()


def _generate_pkce() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


def _encode_oauth_state(payload: dict) -> str:
    data = {
        **payload,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
    }
    return jwt.encode(data, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def _decode_oauth_state(token: str) -> dict:
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except Exception as exc:
        raise ValueError("Invalid or expired OAuth state.") from exc


def _serialize_server(
    server: MCPServerModel,
    authorization_url: str | None = None,
) -> MCPServerResponse:
    if authorization_url:
        status_val = "pending_auth"
    elif server.last_error and not server.is_active:
        status_val = "error"
    elif server.is_active:
        status_val = "connected"
    else:
        status_val = "disconnected"

    return MCPServerResponse(
        id=server.id,
        name=server.name,
        description=server.description,
        server_url=server.server_url,
        transport="streamable_http",
        auth_type=server.auth_type.value,
        status=status_val,
        tools=server.tools or [],
        permissions=[],
        authorization_url=authorization_url,
        last_error=server.last_error,
        created_at=server.created_at,
        updated_at=server.updated_at,
    )


async def _discover_tools(server: MCPServerModel) -> list[str]:
    """Connects to the MCP server and fetches available tool names."""
    headers = {}
    if server.auth_type == MCPAuthType.APIKEY and server.api_key:
        headers["Authorization"] = f"Bearer {decrypt_secret(server.api_key)}"
    elif server.auth_type == MCPAuthType.OAUTH and server.oauth_access_token:
        headers["Authorization"] = f"Bearer {decrypt_secret(server.oauth_access_token)}"

    client = MultiServerMCPClient(
        connections={
            server.id: {
                "transport": "streamable_http",
                "url": server.server_url,
                "headers": headers,
            }
        },
        tool_name_prefix=False,
    )
    tools = await client.get_tools()
    return [t.name for t in tools]


async def _start_oauth_flow(
    server: MCPServerModel,
    redirect_uri: str,
    db: AsyncSession,
) -> str:
    parsed = urlparse(server.server_url)
    origin = f"{parsed.scheme}://{parsed.netloc}"

    async with httpx.AsyncClient(timeout=15, follow_redirects=True) as client:
        auth_server = origin

        # 1. Try RFC 9728 Protected Resource Metadata at origin & subpath
        for prm_url in [
            f"{origin}/.well-known/oauth-protected-resource{parsed.path}",
            f"{origin}/.well-known/oauth-protected-resource",
        ]:
            prm = await client.get(prm_url)
            if prm.status_code == 200:
                servers = prm.json().get("authorization_servers", [])
                if servers:
                    auth_server = servers[0].rstrip("/")
                    break

        # 2. Fetch OAuth 2.0 / OpenID Authorization Server Metadata
        meta = None
        for meta_url in [
            f"{auth_server}/.well-known/oauth-authorization-server",
            f"{auth_server}/.well-known/openid-configuration",
        ]:
            meta_resp = await client.get(meta_url)
            if meta_resp.status_code == 200:
                meta = meta_resp.json()
                break

        if not meta:
            raise ValueError(
                f"Could not discover OAuth metadata from {auth_server}"
            )

        auth_endpoint = meta["authorization_endpoint"]
        token_endpoint = meta["token_endpoint"]
        reg_endpoint = meta.get("registration_endpoint")

        # 3. Dynamic Client Registration (RFC 7591)
        if not server.oauth_client_id:
            if not reg_endpoint:
                raise ValueError(
                    "MCP server does not support OAuth Dynamic Client Registration."
                )

            reg_resp = await client.post(
                reg_endpoint,
                json={
                    "client_name": "NOVA AI Assistant",
                    "redirect_uris": [redirect_uri],
                    "grant_types": ["authorization_code", "refresh_token"],
                    "response_types": ["code"],
                    "token_endpoint_auth_method": "none",
                },
            )
            if reg_resp.status_code not in (200, 201):
                raise ValueError(
                    f"Dynamic client registration failed: {reg_resp.text}"
                )
            reg_data = reg_resp.json()

            server.oauth_client_id = reg_data["client_id"]
            if reg_data.get("client_secret"):
                server.oauth_client_secret = encrypt_secret(
                    reg_data["client_secret"]
                )

    server.oauth_token_endpoint = token_endpoint
    await db.commit()

    verifier, challenge = _generate_pkce()
    signed_state = _encode_oauth_state({
        "server_id": server.id,
        "code_verifier": verifier,
        "redirect_uri": redirect_uri,
        "token_endpoint": token_endpoint,
        "client_id": server.oauth_client_id,
    })

    params = {
        "response_type": "code",
        "client_id": server.oauth_client_id,
        "redirect_uri": redirect_uri,
        "state": signed_state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "resource": server.server_url,
    }
    return f"{auth_endpoint}?{urlencode(params)}"


async def complete_oauth_callback(
    code: str,
    state: str,
    db: AsyncSession,
) -> str:
    pending = _decode_oauth_state(state)

    server = await db.get(MCPServerModel, pending["server_id"])
    if not server:
        raise ValueError("MCP server record not found.")

    payload = {
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": pending["redirect_uri"],
        "client_id": pending["client_id"],
        "code_verifier": pending["code_verifier"],
        "resource": server.server_url,
    }
    if server.oauth_client_secret:
        payload["client_secret"] = decrypt_secret(server.oauth_client_secret)

    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.post(pending["token_endpoint"], data=payload)
        if resp.status_code != 200:
            raise ValueError(f"Token exchange failed: {resp.text}")
        tokens = resp.json()

    server.oauth_access_token = encrypt_secret(tokens["access_token"])
    if tokens.get("refresh_token"):
        server.oauth_refresh_token = encrypt_secret(tokens["refresh_token"])

    expires_in = tokens.get("expires_in", 3600)
    server.oauth_expires_at = datetime.now(timezone.utc) + timedelta(
        seconds=expires_in
    )
    server.is_active = True
    server.last_error = None

    try:
        server.tools = await _discover_tools(server)
    except Exception as exc:
        logger.warning("OAuth succeeded but tool discovery failed: %s", exc)

    await db.commit()
    return server.id


async def create_server(
    body: MCPServerCreate,
    user_id: int,
    redirect_uri: str,
    db: AsyncSession,
) -> MCPServerResponse:
    auth_type = MCPAuthType(body.authentication.type)

    if auth_type == MCPAuthType.APIKEY and not body.authentication.api_key:
        raise HTTPException(status_code=400, detail="API key is required.")

    server = MCPServerModel(
        user_id=user_id,
        name=body.name,
        description=body.description,
        server_url=str(body.connection.url),
        auth_type=auth_type,
        api_key=(
            encrypt_secret(body.authentication.api_key)
            if auth_type == MCPAuthType.APIKEY and body.authentication.api_key
            else None
        ),
        is_active=False,
    )
    db.add(server)
    await db.commit()
    await db.refresh(server)

    return await connect_server(
        server_id=server.id,
        user_id=user_id,
        redirect_uri=redirect_uri,
        db=db,
    )


async def connect_server(
    server_id: str,
    user_id: int,
    redirect_uri: str,
    db: AsyncSession,
) -> MCPServerResponse:
    result = await db.execute(
        select(MCPServerModel).where(
            MCPServerModel.id == server_id,
            MCPServerModel.user_id == user_id,
        )
    )
    server = result.scalar_one_or_none()
    if not server:
        raise HTTPException(status_code=404, detail="MCP server not found")

    if server.auth_type == MCPAuthType.OAUTH and not server.oauth_access_token:
        try:
            auth_url = await _start_oauth_flow(server, redirect_uri, db)
            return _serialize_server(server, authorization_url=auth_url)
        except Exception as exc:
            server.last_error = str(exc)
            server.is_active = False
            await db.commit()
            raise HTTPException(status_code=400, detail=str(exc))

    try:
        tools = await _discover_tools(server)
        server.tools = tools
        server.is_active = True
        server.last_error = None
        await db.commit()
        await db.refresh(server)
        return _serialize_server(server)
    except Exception as exc:
        server.is_active = False
        server.last_error = str(exc)
        await db.commit()
        raise HTTPException(
            status_code=400,
            detail=f"Failed to connect to MCP server: {exc}",
        )


async def disconnect_server(
    server_id: str,
    user_id: int,
    db: AsyncSession,
) -> MCPServerResponse:
    result = await db.execute(
        select(MCPServerModel).where(
            MCPServerModel.id == server_id,
            MCPServerModel.user_id == user_id,
        )
    )
    server = result.scalar_one_or_none()
    if not server:
        raise HTTPException(status_code=404, detail="MCP server not found")

    server.is_active = False
    await db.commit()
    await db.refresh(server)
    return _serialize_server(server)


async def list_servers(
    user_id: int,
    db: AsyncSession,
) -> list[MCPServerResponse]:
    result = await db.execute(
        select(MCPServerModel)
        .where(MCPServerModel.user_id == user_id)
        .order_by(MCPServerModel.created_at.desc())
    )
    servers = result.scalars().all()
    return [_serialize_server(s) for s in servers]


async def get_active_servers(
    user_id: int,
    db: AsyncSession,
) -> list[MCPServerModel]:
    result = await db.execute(
        select(MCPServerModel).where(
            MCPServerModel.user_id == user_id,
            MCPServerModel.is_active.is_(True),
        )
    )
    return list(result.scalars().all())


async def update_server(
    server_id: str,
    user_id: int,
    body: MCPServerUpdate,
    db: AsyncSession,
) -> MCPServerResponse:
    result = await db.execute(
        select(MCPServerModel).where(
            MCPServerModel.id == server_id,
            MCPServerModel.user_id == user_id,
        )
    )
    server = result.scalar_one_or_none()
    if not server:
        raise HTTPException(status_code=404, detail="MCP server not found")

    if body.name is not None:
        server.name = body.name
    if body.description is not None:
        server.description = body.description
    if body.enabled is not None:
        server.is_active = body.enabled
    if body.api_key is not None:
        server.api_key = encrypt_secret(body.api_key)

    await db.commit()
    await db.refresh(server)
    return _serialize_server(server)


async def delete_server(
    server_id: str,
    user_id: int,
    db: AsyncSession,
) -> None:
    result = await db.execute(
        select(MCPServerModel).where(
            MCPServerModel.id == server_id,
            MCPServerModel.user_id == user_id,
        )
    )
    server = result.scalar_one_or_none()
    if not server:
        raise HTTPException(status_code=404, detail="MCP server not found")

    await db.delete(server)
    await db.commit()