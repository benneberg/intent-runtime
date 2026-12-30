# Intent Runtime — Roadmap

This document tracks known bugs, incomplete areas, security hardening tasks, and planned product improvements for **Intent Runtime**. It replaces the legacy `TODO.md` and incorporates all previously uncompleted backlog items alongside findings from the latest codebase audit.

> **Scope Guardrail:** **Intent Runtime** is a domain-agnostic execution kernel—deterministic state machine, fact reconciliation engine, event ledger/replay, and monitoring dashboard. The restaurant table-booking receptionist is a **reference demo workflow** only. Do not add extra hardcoded demo domains or restaurant-specific SaaS features before extracting the declarative workflow definition schema (see P5).

---

## Priority Overview

| Priority | Theme | Focus |
| :--- | :--- | :--- |
| **P0** | Bugs & Correctness | Eliminate remaining deterministic parsing, replay, and test-isolation bugs |
| **P1** | Security & Hardening | Tighten API boundaries, CORS, auth coverage, and production configuration |
| **P2** | Persistence & Reliability | Replace single-node JSON file limits and add real worker backoff/idempotency |
| **P3** | External Integrations | Connect real calendar and messaging providers (carried over from `TODO.md`) |
| **P4** | Product & UX | Improve conversation persistence, replay diffs, accessibility, and mobile ergonomics |
| **P5** | Platform & Long-Term | Multi-tenancy and long-term customer memory (carried over from `TODO.md`) |

---

## P0 — Bugs & Correctness

- [ ] **Dynamic relative date parsing in the heuristic engine** (`src/services/stateMachine.ts`)
  - `parseHeuristicIntentAndFacts` currently hardcodes `"today"` to `2026-06-30` and `"tomorrow"` to `2026-07-01`.
  - Add an optional `referenceDate: Date = new Date()` parameter (plus weekday parsing like `"Friday"` and timezone support) and update tests to inject a deterministic clock.
- [ ] **Improve heuristic intent precedence and entity extraction** (`src/services/stateMachine.ts`)
  - Intent checks currently match `CONFIRM` keywords (`yes`, `sure`) before `REQUEST_BOOKING`, so `"Sure, book a table"` is classified as `CONFIRM`.
  - Time parsing only covers `6pm`/`7pm`/`8pm` and 24-hour `HH:MM`; extend support for full 12-hour formats (`5:30 PM`, `9pm`, `noon`, etc.).
  - Name regex captures only a single word (`[a-zA-Z]+`); support multi-word names and safer party-size matching (avoid false matches like `"for 2026"`).
- [ ] **Event ordering with monotonic sequence numbers** (`src/store/persistence.ts`, `server.ts`)
  - Events created within the same millisecond are sorted by ISO timestamp (`created_at`), which can reorder turn events (`INTENT_PARSED`, `FACTS_EXTRACTED`, `STATE_TRANSITION`) during replay.
  - Add a per-session or global monotonic `seq` number and sort replay/audit queries by `seq`.
- [ ] **Isolate tests from production data store** (`tests/api.test.ts`, `tests/persistence.test.ts`)
  - Vitest tests currently use the singleton `PersistenceStore.getInstance()`, writing test sessions into `data/runtime_store.json`.
  - Support a configurable store path (e.g., `DATA_DIR` / constructor injection) and use temporary directories in tests.
- [ ] **Handle `REJECT` and follow-up turns consistently** (`src/services/stateMachine.ts`, `server.ts`)
  - Clarify whether `REJECT` in `idle` or `awaiting_contact_information` should always clear accumulated facts or only cancel an active booking request.
  - Return a distinct rejection confirmation message instead of the generic greeting when a user cancels an in-progress booking.
- [ ] **Eliminate duplicate `check_availability` / completed-state action loops** (`server.ts`)
  - Re-entering `awaiting_confirmation` after editing contact info or overriding facts does not re-check availability for changed dates/times, and `idempotency_key` is randomly generated per action instead of derived deterministically from `(session_id, action_type, booking_signature)`.
- [ ] **Verify `package.json` dependency alignment and lockfile sync** (`package.json`, `bun.lock`)
  - Confirm `bun.lock` and `node_modules` stay aligned across Bun and npm installs, and tighten `engines.node` to match the installed Vite / TypeScript / `@types/node` requirements (Node 20.19+ or 22+).

---

## P1 — Security & Hardening

- [ ] **Restrict CORS origin policy** (`server.ts`)
  - Replace `Access-Control-Allow-Origin: *` with an environment-driven allowlist (`ALLOWED_ORIGINS`), defaulting to same-origin when unset.
- [ ] **Protect diagnostic and replay endpoints in production** (`server.ts`, `src/services/auth.ts`)
  - `GET /api/db/stats` and `POST /api/session/replay` currently return session facts (including customer names and phone numbers) without authentication.
  - Gate global session listings, replay audits, and PII fields behind `adminAuthMiddleware` (or session-scoped tokens) in production.
- [ ] **Harden rate limiter proxy handling and storage** (`src/services/rateLimiter.ts`)
  - Avoid trusting raw `X-Forwarded-For` headers unless Express `trust proxy` is explicitly configured for the deployment environment.
  - Back the limiter with a shared store (e.g., Redis) when running multiple server instances.
- [ ] **Add rate limiting to admin and replay endpoints** (`server.ts`)
  - Currently only `POST /api/session/input` is rate-limited; protect `/api/session/reset`, `/api/session/facts/override`, and `/api/session/replay`.
- [ ] **Mask or avoid exposing secrets/PII in structured logs** (`src/services/logger.ts`, `server.ts`)
  - Add log redaction helpers for phone numbers, names, and authorization headers.
- [ ] **Strict JSON error handling and HTTP status consistency** (`server.ts`)
  - Add an Express error-handling middleware to catch malformed JSON bodies (`SyntaxError`), unexpected async rejections, and return consistent error envelopes with `request_id`.
- [ ] **Add request correlation IDs across HTTP → Events → Worker** (`server.ts`, `src/services/logger.ts`, `src/services/actionWorker.ts`)
  - Propagate `X-Request-ID` headers through responses, logs, and emitted runtime events.

---

## P2 — Persistence, Worker & Reliability

- [ ] **Pluggable database adapter (SQLite / PostgreSQL)** (`src/store/persistence.ts`)
  - Local `data/runtime_store.json` is single-node only and does not support concurrent writers or horizontal scaling.
  - Introduce a `StorageAdapter` interface with a default local adapter (file/SQLite) and an optional PostgreSQL adapter for production deployments.
- [ ] **Real exponential backoff and jitter in `ActionWorker`** (`src/services/actionWorker.ts`)
  - Current retry logic flips failed jobs straight back to `pending`, causing immediate retries on the next 1-second poll tick.
  - Add `next_retry_at` timestamps with exponential backoff + jitter and configurable retry policy.
- [ ] **Concurrency cap, deduplication, and stale-job recovery** (`src/services/actionWorker.ts`)
  - Limit concurrent in-flight actions inside `processQueue()`.
  - Deduplicate actions by `idempotency_key` before enqueueing/executing.
  - Reset orphaned `running` jobs back to `pending` on server startup after crashes.
- [ ] **Retention policy and pagination for `actionQueue` and `telemetry`** (`src/store/persistence.ts`)
  - `actionQueue` grows unboundedly over time (unlike `events` and `telemetry`).
  - Add archiving/retention limits and true paginated queries for both `actionQueue` and `telemetry`.
- [ ] **Deterministic server-side chat transcript persistence** (`src/store/persistence.ts`, `server.ts`)
  - Bot replies and system messages are currently kept only in browser React state and disappear on refresh or session switch.
  - Persist or reconstruct full conversation turns from the event ledger so switching sessions restores exact chat history.
- [ ] **OpenTelemetry / Prometheus metrics export** (`server.ts`, `src/services/logger.ts`)
  - Expose optional `/metrics` counters and histograms (turn latency, LLM vs. heuristic fallback ratio, action success/DLQ rates, active sessions).

---

## P3 — External Integrations & Connectors *(from `TODO.md`)*

- [ ] **Task 5.1: Real Google Calendar / Booking API Connector** (`CREATE_CALENDAR_EVENT`)
  - Replace the simulated delay in `ActionWorker` with a pluggable handler registry and real Google Calendar API / Cal.com integration (OAuth or service account) with timezone support.
- [ ] **Task 5.2: Real SMS / Email Communication Gateway** (`DISPATCH_CONFIRMATION`, `DISPATCH_REMINDER`)
  - Replace the simulated dispatcher with a live provider adapter (e.g., Twilio for SMS, SendGrid/Resend for email) plus delivery status webhooks and opt-out handling.
- [ ] **Real availability checker** (`CHECK_AVAILABILITY`)
  - Wire `CHECK_AVAILABILITY` to an actual table/slot inventory backend and surface conflicts back to the user before `awaiting_confirmation`.
- [ ] **Admin retry / replay controls for Dead-Letter Queue (DLQ) jobs**
  - Add an authenticated endpoint and UI action to manually retry or dismiss `dead_letter` items.

---

## P4 — Product, UX & Testing Improvements

- [ ] **Reconstruct chat history per session in the UI** (`src/App.tsx`, `src/components/`)
  - Back chat transcripts by server-stored messages or event reconstruction so refreshing the page or switching sessions loads the real conversation.
- [ ] **Authenticated admin panel unlock flow** (`src/components/`)
  - When `ADMIN_API_KEY` is configured in production, allow operators to supply their session admin token cleanly in memory (never persisted in repo or hardcoded) for fact overrides and resets.
- [ ] **End-to-end API & browser tests** (`tests/`)
  - Add real HTTP tests using `supertest` against the Express app (currently `tests/api.test.ts` calls services directly instead of HTTP routes).
  - Add Playwright smoke tests covering desktop and mobile booking flows, fact override validation, and replay audit views.
- [ ] **Interactive replay diff viewer & time-travel debugging**
  - Add side-by-side fact diffs between historical and simulated states, and support jumping to any event turn.
- [ ] **Prompt evaluation & regression harness**
  - Add a golden dataset evaluating LLM extraction accuracy, latency, and fallback rates across prompt versions.
- [ ] **Internationalization & timezone formatting**
  - Support locale-aware dates, 12h/24h time display, and international phone number formatting (`libphonenumber-js`).
- [ ] **Keyboard shortcuts & screen-reader announcements**
  - Add aria-live regions for new chat messages, keyboard navigation in tabs/drawers, and automated accessibility checks (axe).

---

## P5 — Multi-Tenancy & Long-Term Platform *(from `TODO.md`)*

- [ ] **Task 6.1: Multi-Tenant Workspace Partitioning**
  - Add `tenant_id` / `business_id` scoping to sessions, events, telemetry, actions, rate limits, and auth tokens so multiple businesses can operate isolated runtimes with custom personas and workflow definitions.
- [ ] **Task 6.2: Vector Store Long-Term Customer Memory**
  - Add optional retrieval-augmented memory to recognize returning customers (e.g., preferred party size, dietary notes, seating preferences) with explicit privacy and retention controls.
- [ ] **Declarative workflow definition schema**
  - Externalize the booking state machine into a validated JSON/YAML workflow spec so non-booking domains (clinic intake, IT helpdesk, lead qualification) can run on the same kernel.
- [ ] **Streaming responses & voice channel adapter**
  - Support SSE/WebSocket push updates instead of 3-second polling in the dashboard, and explore real-time voice/telephony adapters.
