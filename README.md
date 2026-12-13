<div align="center">

# NOVA — Multi-Agent Workflow Platform

**An AI assistant platform for orchestrating multi-step workflows with LangGraph supervisor routing, Model Context Protocol (MCP) connectors, Human-in-the-Loop (HITL) approvals, and persistent memory.**

[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![LangGraph](https://img.shields.io/badge/LangGraph-1C3C3C?style=flat-square)](https://www.langchain.com/langgraph)
[![MCP](https://img.shields.io/badge/MCP-Streamable_HTTP-6E56CF?style=flat-square)](https://modelcontextprotocol.io/)
[![Next.js](https://img.shields.io/badge/Next.js-App_Router-000000?style=flat-square&logo=next.js&logoColor=white)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)](https://www.docker.com/)

[**Live Application**](https://novaagent-by-parth.vercel.app/) · [**Repository**](https://github.com/ParthDhengle/NOVA)

</div>

---

## Overview

NOVA is a multi-agent AI assistant built on FastAPI, LangGraph, and Next.js. It processes user requests through a supervisor-led execution graph that delegates tasks to specialized workers, connects dynamically to external Model Context Protocol (MCP) servers over Streamable HTTP, enforces Human-in-the-Loop (HITL) verification before running external tools, and maintains short- and long-term conversational context in PostgreSQL.

## Key Features

- **Supervisor-led LangGraph orchestration** — classifies intent, builds context, and routes tasks between direct tools, `mcp_worker`, `researcher_worker`, and streaming response generation.
- **Model Context Protocol (MCP) connectors** — connect custom remote MCP servers via Streamable HTTP with dynamic tool discovery, encrypted secret storage (`Fernet`), and full OAuth 2.0 PKCE + RFC 7591 Dynamic Client Registration.
- **Human-in-the-Loop (HITL) tool approval** — pauses graph execution via LangGraph `interrupt()` before every MCP tool invocation so users can inspect, edit arguments, approve, or cancel actions directly in the chat UI.
- **Workspace & conversation management** — dedicated Next.js App Router views for Chat (`/chat`, `/chat/[chatId]`), Projects (`/projects`), Connectors (`/connectors`), Personalization (`/personalization`), and Settings (`/settings`), with chat pinning, inline renaming, deletion, and `⌘K` search.
- **Persistent memory & checkpointing** — stores users, conversations, messages, encrypted MCP credentials, and LangGraph state checkpoints in PostgreSQL.
- **Cloud deployment** — containerized backend deployed on AWS (ECS, ECR, RDS) with GitHub Actions CI/CD and Next.js frontend hosted on Vercel.

---

## Architecture

### 1. System architecture

```mermaid
flowchart LR
    U[User / Client] --> WEB[Next.js Web App<br/>App Router]
    WEB --> AUTH[JWT & Google OAuth]
    AUTH --> API[FastAPI Backend]

    API --> CHAT[Chat & SSE Stream Service]
    API --> MCPAPI[MCP Connector Service<br/>OAuth 2.0 PKCE + Fernet]

    CHAT --> AI[LangGraph Workflow<br/>Supervisor & Workers]

    AUTH <--> PG[(PostgreSQL<br/>Users, Chats, MCP Servers,<br/>LangGraph Checkpoints)]
    CHAT <--> PG
    MCPAPI <--> PG
    AI <--> PG

    AI --> DTOOLS[Direct Tools<br/>Web Search]
    AI --> EXT[External MCP Servers<br/>Streamable HTTP]
```

**Component responsibilities**

| Component | Responsibility |
|---|---|
| Next.js Web App | App Router UI (`/chat`, `/projects`, `/connectors`, `/personalization`, `/settings`), SSE streaming, and HITL approval cards |
| FastAPI Backend | REST & SSE endpoints, JWT authentication, and MCP OAuth callback handling |
| LangGraph Workflow | Stateful graph execution (`jev` → `build_context` → `supervisor` → workers → `response`) with native `interrupt()` checkpointing |
| MCP Connector Service | Streamable HTTP client, automatic tool discovery, Fernet encryption, and stateless JWT-signed PKCE OAuth 2.0 flows |
| PostgreSQL | Persistent storage for users, conversations, MCP configurations, long-term memory store, and LangGraph checkpoints |
| AWS + Vercel | Containerized FastAPI backend on AWS ECS/ECR/RDS and frontend on Vercel |

---

### 2. Agent execution & HITL workflow

```mermaid
flowchart TD
    START([User Message]) --> JEV[Intent & Routing Classifier]
    JEV --> CTX[Load Memory, Summary & Active MCP Catalog]
    CTX --> SUP[Supervisor Agent]

    SUP -->|Direct Fact| DTOOL[Direct Tools]
    SUP -->|External Action| MCPW[MCP Worker]
    SUP -->|Deep Synthesis| RESW[Researcher Worker]
    SUP -->|Ready to Answer| RESP[Streaming Response Node]

    MCPW --> PLAN[Select Server & Infer Flat Tool Args]
    PLAN --> INT{LangGraph HITL Interrupt}
    INT -->|Rejected| CANCEL[Return Cancellation ToolMessage]
    INT -->|Approved / Edited Args| EXEC[Execute MCP Tool]

    DTOOL --> SUP
    CANCEL --> SUP
    EXEC --> SUP
    RESW --> SUP

    RESP --> END([Stream Markdown Response])
```

**Request lifecycle:**
1. **Context assembly** — loads recent conversation history, optional conversation summary, user memory, and active MCP servers.
2. **Supervisor routing** — selects direct tools, `mcp_worker`, or `researcher_worker`.
3. **Human verification** — `mcp_worker` triggers a native LangGraph `interrupt()`, pausing the SSE stream until the user approves or rejects the tool call via `POST /api/chat/{chat_id}/approve`.
4. **Streaming response** — formats verified execution results into structured Markdown and updates persistent state.

---

## Technology Stack

| Layer | Technologies | Purpose |
|---|---|---|
| Web Frontend | Next.js (App Router), TypeScript, Tailwind CSS | Multi-route workspace UI, SSE streaming, Markdown & code rendering |
| API Backend | Python 3.11+, FastAPI, Uvicorn | Async REST/SSE APIs, proxy-aware OAuth callbacks, authentication |
| Agent Orchestration | LangGraph, LangChain (`langchain-groq`, `langchain-mcp-adapters`) | Supervisor-worker graph, structured tool planning, HITL interrupts |
| Security & Auth | JWT (`HS256`), Google OAuth, `cryptography` (Fernet), PKCE | User sessions, stateless OAuth state tokens, encrypted MCP secrets |
| Persistence | PostgreSQL (`asyncpg`, SQLAlchemy, `langgraph-checkpoint-postgres`) | Relational data, long-term store, and resumable graph checkpoints |
| Observability | LangSmith | Workflow tracing and debugging |
| Deployment & CI/CD | Docker, AWS ECS, ECR, RDS, GitHub Actions, Vercel | Containerized backend and automated frontend/backend deployments |

---

## Local Development

### Prerequisites

- Python 3.11+
- Node.js 18+
- PostgreSQL 15+
- Git

### 1. Clone the repository

```bash
git clone https://github.com/ParthDhengle/NOVA.git
cd NOVA
```

### 2. Configure environment variables

**1. Backend (`backend/.env`)**

Create `backend/.env` and configure your keys, database URLs, and encryption secrets:

```env
# LLM & Search Providers
GEMINI_API_KEY=your_gemini_api_key
GROQ_API_KEY=your_groq_api_key
OPENROUTER_API_KEY=your_openrouter_api_key
TYPESAFE_BASE_URL=https://openrouter.ai/api
SERPER_API_KEY=your_serper_api_key

# PostgreSQL Databases
SQLALCHEMY_DB_URL=postgresql+asyncpg://postgres:password@localhost:5432/NOVA
LANGGRAPH_DB_URL=postgresql://postgres:password@localhost:5432/NOVA

# Context & Memory Window
MAX_TOKENS=100000
KEEP_MESSAGES=8

# LangSmith Tracing (Optional)
LANGSMITH_API_KEY=your_langsmith_api_key
LANGSMITH_TRACING=true
LANGSMITH_ENDPOINT=https://api.smith.langchain.com
LANGSMITH_PROJECT=NOVA

# Authentication & Encryption
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=http://localhost:8000/auth/google/callback

ACCESS_TOKEN_EXPIRE_MINUTES=30
ALGORITHM=HS256
SECRET_KEY=replace_with_a_secure_random_secret
MCP_ENCRYPTION_KEY=replace_with_a_32_byte_url_safe_base64_fernet_key
```

Generate valid values for `SECRET_KEY` and `MCP_ENCRYPTION_KEY`:

```bash
python -c "import secrets; from cryptography.fernet import Fernet; print('SECRET_KEY=' + secrets.token_urlsafe(32)); print('MCP_ENCRYPTION_KEY=' + Fernet.generate_key().decode())"
```

**2. Frontend (`frontend/.env.local`)**

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### 3. Start the Backend (Windows PowerShell)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload
```

- **API Base:** `http://127.0.0.1:8000`
- **Swagger Docs:** `http://127.0.0.1:8000/docs`

### 4. Start the Frontend

```powershell
cd frontend
npm install
npm run dev
```

- **Web App:** `http://localhost:3000`

---

## Deployment

- **Backend (AWS):** Built with Docker, pushed to Amazon ECR, and deployed on Amazon ECS connected to PostgreSQL on Amazon RDS via GitHub Actions. Reverse-proxy headers (`X-Forwarded-Proto`) are enabled so OAuth callback URLs resolve to `https://` automatically.
- **Frontend (Vercel):** Deployed from `frontend/` with `NEXT_PUBLIC_API_URL` pointing to the production FastAPI backend.

---

## Roadmap

- [x] Supervisor-worker LangGraph orchestration & persistent PostgreSQL checkpoints
- [x] MCP Streamable HTTP server connectors with OAuth 2.0 PKCE & Dynamic Client Registration
- [x] Human-in-the-Loop (HITL) approval cards for MCP tool calls
- [x] Multi-route Next.js App Router workspace (`/chat`, `/projects`, `/connectors`, `/personalization`, `/settings`)
- [ ] MCP resources, prompts, and file-attachment support
- [ ] Automated RAG evaluation and retrieval quality benchmarks
- [ ] Desktop application wrapper (Electron)

---

## Contributing

Issues and focused pull requests are welcome. Please open an issue first to discuss major architectural changes, and never commit `.env` files, API keys, or credentials.

## License

NOVA is licensed under the [MIT License](LICENSE).

---

<div align="center">

Built by **[Parth Dhengle](https://github.com/ParthDhengle)**

</div>