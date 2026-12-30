# Intent Runtime Architecture

## 1. Purpose

Intent Runtime is a deterministic execution kernel for conversational AI workflows. It currently bundles a single reference demo workflow (`table_booking`, an AI receptionist) to exercise the full runtime pipeline.

It accepts conversational input, extracts structured facts, reconciles those facts with the current session, evaluates a deterministic workflow state, persists the resulting session and event data, and dispatches asynchronous actions through a background worker.

The central architectural boundary is:

> Language-model or heuristic interpretation may propose structured information, but workflow state changes are decided exclusively by deterministic runtime code.

The current implementation is a TypeScript application with an Express/Vite server, a responsive React 19 dashboard, atomic file-backed persistence (`data/runtime_store.json`), deterministic workflow logic, and an asynchronous action worker.

---

## 2. High-level Architecture

```text
            ┌─────────────────────┐
            │   Browser / Client  │
            │  conversational UI  │
            └──────────┬──────────┘
                       │
                       ▼
            ┌─────────────────────┐
            │     HTTP Server     │
            │     server.ts       │
            │                     │
            │ validation          │
            │ authentication      │
            │ rate limiting       │
            │ session endpoints   │
            │ diagnostics         │
            └──────────┬──────────┘
                       │
                       ▼
            ┌─────────────────────┐
            │ Input interpretation│
            │                     │
            │ Gemini when set     │
            │ heuristic fallback  │
            └──────────┬──────────┘
                       │
            intent + extracted facts
                       │
                       ▼
            ┌─────────────────────┐
            │ Deterministic       │
            │ Workflow Engine     │
            │                     │
            │ stateMachine.ts     │
            └───────┬─────┬───────┘
                    │     │
          session   │     │ events / actions
          state     │     │
                    ▼     ▼
            ┌──────────┐ ┌──────────────┐
            │ Store    │ │ Action Queue │
            │          │ │              │
            │ sessions │ │ async worker │
            │ events   │ │ retries / DLQ│
            │ jobs     │ └───────┬──────┘
            └──────────┘         │
                                 ▼
                          External effects
                          (simulated)
```

The frontend lives under `src/components/` and `src/App.tsx`, runtime services live under `src/services/`, and persistence lives under `src/store/`.

---

## 3. Runtime Responsibilities

### 3.1 HTTP / API Boundary

`server.ts` is the application boundary exposing:

- Health, liveness, and readiness probes (`/api/health`, `/api/health/live`, `/api/health/ready`)
- Conversational session input (`POST /api/session/input`)
- Administrative fact overrides (`POST /api/session/facts/override`)
- Session reset (`POST /api/session/reset`)
- Deterministic replay (`POST /api/session/replay`)
- Persistence statistics and paginated events (`GET /api/db/stats`)

Vite is imported dynamically only when `NODE_ENV !== "production"`, allowing production containers to serve compiled assets from `dist/` without dev dependencies.

### 3.2 Input Interpretation

Conversational input is converted into structured intent and booking facts before the workflow engine runs:

1. **Gemini-based interpretation** when `GEMINI_API_KEY` is configured (model configurable via `GEMINI_MODEL`, defaulting to `gemini-2.5-flash`).
2. **Deterministic heuristic fallback** (`parseHeuristicIntentAndFacts`) when no key is set or when the model call fails.

Recognized intents:

- `REQUEST_BOOKING`
- `PROVIDE_INFORMATION`
- `CONFIRM`
- `REJECT`
- `CHITCHAT`
- `OTHER`

Extracted booking facts: `date`, `time`, `party_size`, `name`, `phone`.

---

## 4. Session Facts and State (Reference Demo: `table_booking`)

A `RuntimeSession` separates known data (`facts`) from workflow progress (`current_state`), with an optimistic concurrency `version` integer. In the bundled `table_booking` reference demo:

- **Facts** describe what is known about the booking (`date`, `time`, `party_size`, `name`, `phone`).
- **State** describes what the workflow requires next (`idle`, `awaiting_date`, `awaiting_time`, `awaiting_contact_information`, `awaiting_confirmation`, `completed`).

If `date` and `time` are present and `party_size` is omitted, `evaluateMissingFields()` defaults `party_size` to `2`.

---

## 5. Deterministic Workflow Engine

Implemented in `src/services/stateMachine.ts`:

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

Transition logic evaluates `(current_state, intent, merged_facts, newly_extracted_facts) -> next_state`. Each turn commits facts and the new state in a single atomic `updateSession()` call.

---

## 6. Persistence

Implemented in `src/store/persistence.ts` using a local JSON store at `data/runtime_store.json`:

- Atomic disk flushes via temp-file write + rename (`runtime_store.json.tmp` → `runtime_store.json`).
- Cryptographically random UUIDs via `crypto.randomUUID()`.
- Optimistic concurrency checks via `version` / `expected_version`.
- Retention caps on `events` (2,000) and `telemetry` (1,000) with paginated `/api/db/stats` queries.

Because storage is file-backed, it targets single-node execution; see [ROADMAP.md](./ROADMAP.md) for the planned database adapter.

---

## 7. Event History and Replay

Every significant step is appended to the event list (`INPUT_RECEIVED`, `INTENT_PARSED`, `FACTS_EXTRACTED`, `STATE_TRANSITION`, `FACTS_OVERRIDDEN`, `ANOMALY_DETECTED`, `ACTION_*`).

`POST /api/session/replay` walks a session's input turns sequentially, replays `REJECT` resets and `FACTS_OVERRIDDEN` events, executes `computeNextState()`, and flags any divergence between simulated and recorded states.

---

## 8. Asynchronous Actions

Implemented in `src/services/actionWorker.ts`:

- Polls queued actions off the synchronous request path (`CHECK_AVAILABILITY`, `CREATE_CALENDAR_EVENT`, `DISPATCH_CONFIRMATION`, `DISPATCH_REMINDER`).
- Tracks `retries` / `max_retries` and routes exhausted jobs to `dead_letter`.
- Drains active jobs and flushes persistence state on `SIGTERM` / `SIGINT`.

External provider execution is currently simulated; pluggable real connectors are tracked in [ROADMAP.md](./ROADMAP.md).

---

## 9. Validation, Authentication, and Rate Limiting

- **`src/services/validation.ts`** — Zod schemas validate all request bodies, query strings, ISO dates, 24h times, phone characters, and party-size bounds (`1–50`).
- **`src/services/auth.ts`** — Protects `/api/session/reset` and `/api/session/facts/override` using constant-time comparison (`crypto.timingSafeEqual`). Fails closed (`503`) in production if `ADMIN_API_KEY` is unset.
- **`src/services/rateLimiter.ts`** — Sliding-window IP limiter (60 req/min) on `POST /api/session/input` with `X-RateLimit-*` response headers and an `.unref()` cleanup timer.

---

## 10. Frontend Workspace

The browser UI under `src/App.tsx` and `src/components/` is strictly a presentation and interaction layer over the HTTP API:

- Displays real server readiness metadata (`/api/health/ready`) and actual stored metrics without synthetic fallbacks.
- Supports desktop multi-pane layout and mobile bottom-tab navigation (`Chat`, `State`, `Facts`, `Activity`, `Replay`).
- Passes `expected_version` during manual fact overrides so optimistic concurrency conflicts surface inline.

---

## 11. Testing

Vitest suites live under `tests/`:

- `tests/stateMachine.test.ts` — Deterministic transitions, missing-field evaluation, replies, and heuristic parsing
- `tests/validation.test.ts` — Zod input, fact, override, and pagination schemas
- `tests/persistence.test.ts` — Session lifecycle, optimistic locking, and event pagination
- `tests/api.test.ts` — End-to-end booking flow and override integration

---

## 12. Architectural Invariants

1. **Workflow state is deterministic** — Next states are decided strictly by explicit runtime logic.
2. **LLM output is not authoritative** — Model output proposes intents/facts; runtime code validates and reconciles them.
3. **Side effects are asynchronous** — External work is enqueued onto the action queue outside the synchronous transition path.
4. **Session state is persisted** — Authoritative state survives process restarts.
5. **Runtime activity is observable** — Transitions, telemetry, and actions are recorded for inspection and replay.
6. **Untrusted input is validated at boundaries** — Zod schemas reject malformed inputs before runtime execution.
7. **Administrative operations are protected** — Reset and manual override routes require authentication in production.

---

## 13. Keeping This Document Current

Update `ARCHITECTURE.md` only when changing an architectural boundary or invariant (such as swapping the persistence backend, changing the state model, or introducing a real external action runner). Planned improvements and open bugs belong in [ROADMAP.md](./ROADMAP.md).
