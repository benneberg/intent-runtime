# Intent Runtime

> A deterministic state machine execution kernel, continuous fact reconciliation engine, and interactive monitoring dashboard for conversational AI workflows.

[![CI](https://github.com/benneberg/intent-runtime/actions/workflows/ci.yml/badge.svg)](https://github.com/benneberg/intent-runtime/actions/workflows/ci.yml)
[![Docker Build](https://github.com/benneberg/intent-runtime/actions/workflows/docker.yml/badge.svg)](https://github.com/benneberg/intent-runtime/actions/workflows/docker.yml)
[![Security Audit](https://github.com/benneberg/intent-runtime/actions/workflows/security.yml/badge.svg)](https://github.com/benneberg/intent-runtime/actions/workflows/security.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Vitest](https://img.shields.io/badge/Tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)

---

**Intent Runtime** turns natural-language input into structured facts, reconciles them against session state, advances an explicit deterministic state machine, persists an auditable event ledger, and queues asynchronous side effects.

> **Note:** This repository ships with a **table-booking AI receptionist** as its single **reference demo workflow** to exercise the runtime end-to-end. The goal is the execution kernel itself—not a restaurant booking product.

Its core invariant:

> **Language models may propose intents and facts, but deterministic runtime code remains authoritative for workflow state and side effects.**

---

## Key Features

- **Deterministic State Machine** — Advances sessions through explicit states, skipping steps whenever required facts are already reconciled.
- **Fact Extraction & Reconciliation** — Merges newly extracted facts with existing session state, enforces schema bounds, and rejects invalid values (`party_size <= 0`).
- **LLM with Heuristic Fallback** — Uses the Gemini API (`@google/genai`) when `GEMINI_API_KEY` is configured and falls back cleanly to a deterministic rule-based parser when offline or unconfigured.
- **Event Ledger & Replay Audit** — Records runtime events (`INPUT_RECEIVED`, `INTENT_PARSED`, `FACTS_EXTRACTED`, `STATE_TRANSITION`, `FACTS_OVERRIDDEN`, `ACTION_*`) and replays them deterministically to surface discrepancies.
- **Async Action Queue & DLQ** — Decouples side effects (`CHECK_AVAILABILITY`, `CREATE_CALENDAR_EVENT`, `DISPATCH_CONFIRMATION`) into a background worker with retry tracking and dead-letter queue states *(external connectors are currently simulated)*.
- **Boundary Validation & Auth** — Enforces Zod schemas, sliding-window rate limiting, idempotency keys (`request_id`), optimistic concurrency control (`version`), and constant-time admin API key checks on override/reset routes.
- **Interactive Monitoring Workspace** — Built with React 19 and Tailwind CSS v4, featuring a streamlined desktop layout and mobile bottom-tab navigation across **Chat**, **State**, **Activity**, and **Replay**.

---

## Reference Demo Workflow (`table_booking`)

The kernel currently exercises a single bundled demo workflow—a restaurant table-booking receptionist—with the following states and fact schema (`date`, `time`, `party_size`, `name`, `phone`):

```text
idle
  └── booking request / facts ──► evaluateMissingFields()
                                      ├── missing date ───────► awaiting_date
                                      ├── missing time ───────► awaiting_time
                                      ├── missing name/phone ─► awaiting_contact_information
                                      └── all facts ready ────► awaiting_confirmation
                                                                    ├── confirm ──► completed
                                                                    └── reject  ──► idle
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for system boundaries and invariants, and [ROADMAP.md](./ROADMAP.md) for known limitations and upcoming work.

---

## Quick Start

### Prerequisites

- **Node.js 20+** (or **Bun**)
- Optional: a `GEMINI_API_KEY` (without one, the runtime runs in deterministic heuristic mode)

### Local Setup

```bash
git clone https://github.com/benneberg/intent-runtime.git
cd intent-runtime
npm install
cp .env.example .env
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Docker

```bash
docker build -t intent-runtime .
docker run -p 3000:3000 -e ADMIN_API_KEY=change-me intent-runtime
```

> **Note:** In production (`NODE_ENV=production`), `ADMIN_API_KEY` must be set to enable `POST /api/session/reset` and `POST /api/session/facts/override`. Without it, those endpoints return `503 Service Unavailable`.

---

## Configuration

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `GEMINI_API_KEY` | No | — | Gemini API key for LLM intent and fact extraction. Falls back to heuristic mode when unset. |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Overrides the Gemini model ID used for parsing. |
| `ADMIN_API_KEY` | Prod | — | Token required in `Authorization: Bearer <key>` or `X-Admin-Key` for override and reset endpoints. |
| `APP_URL` | No | `http://localhost:3000` | Base URL where the runtime is hosted. |
| `DEBUG` | No | `false` | Set to `true` to enable verbose `DEBUG` logs in production. |

See [`.env.example`](./.env.example).

---

## API Reference

### Health Probes

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Basic service status and uptime |
| `GET` | `/api/health/live` | Liveness probe (PID, memory usage) |
| `GET` | `/api/health/ready` | Readiness probe (store status, active runtime mode/model) |

### Runtime & Session Operations

| Method | Path | Auth | Description |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/session/input` | Rate limited | Submit conversational text with optional `request_id` idempotency key |
| `GET` | `/api/db/stats` | — | Fetch sessions, paginated events (`page`, `limit`, `session_id`), telemetry, and action queue |
| `POST` | `/api/session/replay` | — | Replay a session's event stream through the state machine to detect discrepancies |
| `POST` | `/api/session/facts/override` | Admin | Manually override booking facts with optional optimistic lock (`expected_version`) |
| `POST` | `/api/session/reset` | Admin | Reset a session back to `idle` and clear its events and queued actions |

**Example request:**

```bash
curl -X POST http://localhost:3000/api/session/input \
  -H "Content-Type: application/json" \
  -d '{
    "session_id": "demo-session-1",
    "text": "I would like to book a table for 4 guests tomorrow at 7pm",
    "request_id": "req-001"
  }'
```

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Express + Vite development server on port 3000 |
| `npm test` | Run the Vitest test suite once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run build` | Build the React frontend (`dist/`) and server bundle (`dist/server.cjs`) |
| `npm start` | Start the compiled production server |
| `npm run clean` | Remove build and coverage artifacts |

---

## Project Structure

```text
├── server.ts                    # Express HTTP boundary, Gemini integration & Vite dev middleware
├── src/
│   ├── App.tsx                  # Responsive dashboard shell & state orchestration
│   ├── types.ts                 # Shared domain types
│   ├── components/              # Modular UI views (chat, state graph, facts, sessions, inspector, replay)
│   ├── services/
│   │   ├── stateMachine.ts      # Deterministic transitions, replies & heuristic parser
│   │   ├── validation.ts        # Zod request and fact schemas
│   │   ├── auth.ts              # Constant-time admin API key middleware
│   │   ├── rateLimiter.ts       # Sliding-window IP rate limiter
│   │   ├── actionWorker.ts      # Background action queue processor with retries & DLQ
│   │   └── logger.ts            # Structured JSON logger
│   └── store/
│       └── persistence.ts       # Atomic JSON file store (data/runtime_store.json)
├── tests/                       # Vitest unit, validation, persistence & flow tests
├── Dockerfile                   # Multi-stage production container build
├── ARCHITECTURE.md              # Implemented architecture & invariants
└── ROADMAP.md                   # Known issues, hardening tasks & future roadmap
```

---

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Current system boundaries, data flow, and architectural invariants.
- [ROADMAP.md](./ROADMAP.md) — Prioritized bugs, security hardening, and planned features.
- [CONTRIBUTING.md](./CONTRIBUTING.md) — Development workflow and PR guidelines.
- [SECURITY.md](./SECURITY.md) — Vulnerability disclosure policy and security practices.
- [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) — Community standards.

---

## License

MIT — see [LICENSE](./LICENSE).
