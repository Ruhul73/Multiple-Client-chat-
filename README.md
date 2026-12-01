# ChatHub — Multiple Client Chat Room

A full-stack, real-time multi-client messaging workspace inspired by WhatsApp Web usability, built with **React + TypeScript + Vite** on the frontend and **Python + FastAPI + WebSockets + SQLAlchemy + Alembic** on the backend.

> **Product & Privacy Boundary:** ChatHub is an independent messaging workspace. It does not connect to WhatsApp, import WhatsApp chats, or transmit messages through WhatsApp. Seeded demo records are explicitly flagged (`is_sample: true`) and labeled `Sample Data` in the UI.

## Architecture Overview

- **Frontend (`frontend/`)**: React 19, TypeScript, Vite, Lucide icons, custom responsive CSS (`100dvh`, desktop 3-pane / tablet rail / mobile single-view navigation), native `<dialog>` modals, IME-safe `Enter`-to-submit composer, REST + authenticated WebSocket client with exponential-backoff reconnect and missed-message sync.
- **Backend (`backend/`)**: FastAPI, Argon2id password hashing (`pwdlib`), JWT bearer authentication with logout token revocation, sliding-window rate limiting, SQLAlchemy 2.0 ORM, Alembic schema migrations, and authenticated WebSockets (`/api/ws`).
- **Database**: SQLite (`sqlite:///./chathub.db`) by default for zero-config local development, with full PostgreSQL compatibility via `DATABASE_URL` (`postgresql+psycopg://...`).

## Project Structure

```text
.
├── backend/
│   ├── alembic/                 # Alembic migration environment and versions
│   ├── app/
│   │   ├── api/routes/          # health, auth, clients, conversations, analytics
│   │   ├── core/                # config, logging, rate limiting, Argon2/JWT security
│   │   ├── db/                  # SQLAlchemy session, Base, sample data seeder
│   │   ├── models/              # User, Client, Conversation, Message, ConversationReadState
│   │   ├── schemas/             # Pydantic request/response contracts (UTC timestamps)
│   │   ├── services/            # Auth, client, conversation, analytics business logic
│   │   ├── websocket/           # Authenticated ConnectionManager and WS event router
│   │   └── main.py              # FastAPI application entrypoint
│   ├── tests/                   # Pytest unit, API, security, and WebSocket tests
│   ├── .env.example
│   ├── alembic.ini
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── components/          # layout, chat, clients, analytics, settings, common
│   │   ├── hooks/               # AuthProvider, ToastProvider
│   │   ├── pages/               # AuthPage, DashboardPage
│   │   ├── services/            # apiClient, authApi, clientsApi, conversationsApi, wsClient
│   │   ├── styles/              # global.css (dark emerald/slate responsive theme)
│   │   ├── tests/               # Vitest + React Testing Library tests
│   │   ├── types/               # TypeScript API contracts
│   │   └── utils/               # Local time formatting & ARIA validation sync
│   ├── .env.example
│   ├── package.json
│   └── vite.config.ts
└── README.md
```

## Setup & Environment Variables

1. **Backend environment**:
   ```bash
   cd backend
   cp .env.example .env
   ```
   Edit `backend/.env` and set a strong `JWT_SECRET_KEY` (at least 16 characters; use `openssl rand -hex 32` in production).

2. **Frontend environment (optional for local dev)**:
   ```bash
   cd frontend
   cp .env.example .env
   ```
   By default, `frontend/vite.config.ts` proxies `/api` HTTP and WebSocket traffic to `http://127.0.0.1:8000`.

## Running Database Migrations & Starting the App

### 1. Start the Backend (`http://127.0.0.1:8000`)

```bash
cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

On initial startup with `SEED_SAMPLE_DATA=true`, the backend seeds one clearly labeled sample operator account and 3 sample client conversations (`Alice Cooper`, `John Doe`, `Sarah Khan`):
- **Sample Email:** `demo@chathub.app`
- **Sample Password:** `DemoUser!2026`

### 2. Start the Frontend (`http://localhost:5173`)

In a second terminal:
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Running Tests & Builds

### Backend Tests (`pytest`)
```bash
cd backend
uv run pytest -v
```
Covers registration/login/logout token revocation, password hashing, private route guards, client CRUD/search/archive, cross-user tenant isolation, cursor pagination, unread/read state, idempotent messaging, rate limiting, and authenticated WebSocket two-session real-time broadcast + error handling.

### Frontend Tests & Typecheck/Production Build
```bash
cd frontend
npm test
npm run build
```

## API & WebSocket Reference

- `GET /api/health` — Database and API health check
- `POST /api/auth/register` / `POST /api/auth/login` / `POST /api/auth/logout` / `GET /api/auth/me` / `PATCH /api/auth/me`
- `GET /api/clients` / `POST /api/clients` / `GET /api/clients/{id}` / `PATCH /api/clients/{id}` / `DELETE /api/clients/{id}`
- `GET /api/conversations` / `POST /api/conversations`
- `GET /api/conversations/{id}/messages` / `POST /api/conversations/{id}/messages` / `PATCH /api/conversations/{id}/read`
- `GET /api/analytics` — Real database metrics summary
- `WS /api/ws?token=<jwt>` — Events: `connection:ready`, `message:send`, `message:ack`, `message:new`, `message:error`, `conversation:read`, `ping`/`pong`

## Production Deployment Notes

1. Use PostgreSQL (`DATABASE_URL=postgresql+psycopg://user:pass@host:5432/chathub`) and install `psycopg[binary]`.
2. Set `ENVIRONMENT=production`, `SEED_SAMPLE_DATA=false`, a strong `JWT_SECRET_KEY`, and exact `CORS_ORIGINS` (`https://your-domain.com`).
3. Run `alembic upgrade head` prior to starting Uvicorn/Gunicorn workers behind HTTPS/WSS reverse proxy (e.g., Nginx/Caddy).
4. Serve the built `frontend/dist` static bundle via CDN or reverse proxy routing `/api` to FastAPI.

## Known Limitations & Scope Boundaries

- **MVP scope**: Focuses on single-operator multi-client inbox management, persistent chat history, and real-time multi-session sync. File attachments, typing indicators, message editing/deletion, and team roles (Phase 2) are intentionally deferred.
- **No external WhatsApp linking**: Messages are stored and delivered within ChatHub only.
- **In-memory rate limiting & token revocation**: Suitable for single-instance deployment; multi-worker production deployments should back rate limits and revoked JTIs with Redis.
