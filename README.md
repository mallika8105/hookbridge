# HookBridge

**Webhook relay, retry and payload debugger.** HookBridge receives signed webhooks from Razorpay and GitHub, verifies them, and queues them for delivery to your own service. Failed deliveries are retried with exponential backoff, and events that never get through are isolated in a dead-letter queue. A React dashboard streams every attempt live.

![Overview dashboard](docs/screenshots/overview.jpg)

**Stack:** Node.js · Express 5 · TypeScript · PostgreSQL 16 · Redis 7 · BullMQ · Zod · Server-Sent Events · React 19 + Vite + Tailwind + React Router + Recharts · Postman/Newman · Docker/Podman · GitHub Actions

---

## What it does

| Capability | How |
|---|---|
| **Ingestion gateway** | `POST /webhooks/:provider/:endpointId` checks the HMAC-SHA256 signature over the exact raw request bytes, validates the payload with Zod, and returns `202` once the event is safely queued. |
| **Idempotency** | Provider delivery IDs (`x-razorpay-event-id`, `x-github-delivery`, or `x-idempotency-key`) are protected by a `UNIQUE(provider, idempotency_key)` constraint. A repeat delivery hits PostgreSQL error `23505` and gets `200 {duplicate:true}` without being queued again. |
| **Async delivery** | A BullMQ worker forwards each event to the endpoint's target URL with a 10 s timeout. It retries 5xx, 408, 429 and network errors up to 5 times with exponential backoff (2 s → 4 s → 8 s → 16 s). Other 4xx responses fail immediately. |
| **Dead-letter queue** | When all attempts fail, the event is marked `DLQ` in Postgres and parked in a `webhook-dlq` queue. One click replays it, and attempt numbers keep counting from where they stopped. |
| **Live debugger** | The worker publishes status changes on Redis pub/sub, and the API streams them to the browser over SSE. The inspector drawer shows headers, payload and an attempt timeline with latency. |
| **Dashboard** | An overview with delivery KPIs, events over time by status, delivery outcome, a retry histogram, p50/p95 latency and per-endpoint health (from `GET /api/metrics`, all in SQL). There are also pages for events (filters + search), endpoints, the dead-letter queue (bulk replay) and the simulator. |
| **Mock receiver** | `POST /mock-target` can be switched to return 200, fail the first N attempts, fail randomly, respond slowly, or always fail. It's used for demos and the load test. |

## Architecture

```mermaid
flowchart LR
  P[Razorpay / GitHub] -- signed POST --> API
  subgraph HookBridge
    API[Express API<br/>HMAC · Zod · idempotency] -- INSERT event --> PG[(PostgreSQL)]
    API -- enqueue --> Q[[BullMQ<br/>webhook-delivery]]
    Q --> W[Worker<br/>backoff · DLQ]
    W -- attempts / status --> PG
    W -- exhausted --> DLQ[[webhook-dlq]]
    W -- publish --> R((Redis pub/sub))
    R -- subscribe --> API
  end
  W -- POST + x-hookbridge-signature --> T[Your service / mock target]
  API -- SSE --> UI[React dashboard]
```

## Results

### Delivery under transient 5xx failures: `npm run load:5xx`

The script sends 500 correctly signed webhooks while the mock target returns **503 on a random 30% of attempts**, and one chosen "poison" event always fails. Real output (28 Dec 2026, MacBook, local Postgres and Redis in Podman):

```
──────────────────────────────────────────────────────────
 HookBridge delivery report
──────────────────────────────────────────────────────────
 webhooks sent                       500
 accepted (202)                      500
 delivered                           498  (99.6%)
   on first attempt                  340
   recovered by retry                158
 isolated in DLQ                     2  load-my7l51wa-419, load-my7l51wa-poison
 still pending (timeout)             0
 delivery attempts made              738  (mock target: 498 ok / 240 x 503)
 attempts needed when delivered      1:340  2:110  3:31  4:10  5:7
 ingest latency p50 / p95 / max      16 / 37 / 55 ms
 time to settle all events           32.5 s
──────────────────────────────────────────────────────────
```

Three consecutive runs delivered **498, 497 and 497 of 500 (99.4–99.6%)**. Every failure ended in the DLQ, and no event was lost or left pending. Apart from the planned poison event, the DLQ entries are events that happened to fail all 5 attempts by chance. At a 30% per-attempt failure rate that happens to 0.3⁵ ≈ 0.24% of events, about 1.2 per 500, which matches what we measured.

### Regression suite: `npm run test:postman`

[`postman/HookBridge_Regression.postman_collection.json`](postman/HookBridge_Regression.postman_collection.json) has **47 test cases**. They cover auth (including an expired JWT signed in the pre-request script), endpoint CRUD, valid, tampered, missing and wrongly prefixed signatures, a body changed after signing, Zod schema mismatches, malformed JSON, duplicate deliveries, retry → DLQ → replay, pagination, secret rotation, and disabled or deleted endpoints.

```
│                requests │               57 │                0 │
│              assertions │               87 │                0 │
│ total run duration: 37.4s                                     │
```

The suite also runs in GitHub Actions against real Postgres and Redis service containers (see [`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

## Screens

| Events with the inspector open | Dead-letter queue |
|---|---|
| ![Events](docs/screenshots/events-inspector.jpg) | ![Dead-letter queue](docs/screenshots/dead-letter.jpg) |
| **Endpoints** | **Target simulator** |
| ![Endpoints](docs/screenshots/endpoints.jpg) | ![Simulator](docs/screenshots/simulator.jpg) |

To fill the dashboard with realistic data, run `npm run demo:traffic`. It sends a steady stream of signed webhooks to the demo endpoints through the real pipeline while the simulator cycles through healthy, flaky, outage and down phases.

## Run it locally

Requirements: Node 22+, and Podman or Docker.

### Option A: everything in containers

```bash
podman compose up -d --build               # or: docker compose up -d --build
podman compose exec api node dist/db/seedDemo.js   # optional demo user
```

The dashboard runs on http://localhost:8080 (nginx serves the build and proxies the API and SSE), and the API on http://localhost:4000. The Postman suite and load test run unchanged against this setup.

### Option B: run the services yourself for development

```bash
# 1. Postgres 16 + Redis 7
podman compose up -d postgres redis        # or: docker compose up -d postgres redis

# 2. API + worker (two terminals)
cd backend && npm install
cp ../.env.example .env                    # defaults work as-is
npm run dev                                # API on :4000 (applies the schema on boot)
npm run dev:worker                         # delivery worker

# 3. Dashboard
cd frontend && npm install && npm run dev  # http://localhost:5173

# 4. Optional: demo user with a Razorpay and a GitHub endpoint
cd backend && npm run seed:demo            # credentials: DEMO_EMAIL / DEMO_PASSWORD in .env.example

# 5. Tests
cd backend && npm test                     # unit tests (HMAC verification)
npm install && npm run test:postman        # from repo root, with API + worker running
npm run load:5xx                           # 500-event resilience test
```

### Sending a webhook by hand

```bash
SECRET=whsec_...   # from the dashboard
BODY='{"entity":"event","account_id":"acc_1","event":"payment.captured","contains":["payment"],"payload":{},"created_at":1766900000}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$SECRET" -hex | sed 's/^.* //')
curl -X POST localhost:4000/webhooks/razorpay/1 \
  -H 'content-type: application/json' \
  -H "x-razorpay-event-id: evt_$(date +%s)" \
  -H "x-razorpay-signature: $SIG" \
  -d "$BODY"
```

## API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | — | Email + password → JWT |
| GET | `/api/auth/me` | JWT | Current user |
| GET/POST | `/api/endpoints` | JWT | List / create endpoints (secret generated) |
| GET/PATCH/DELETE | `/api/endpoints/:id` | JWT | Read, update, rotate secret, enable/disable, delete |
| POST | `/api/endpoints/:id/test` | JWT | Send a correctly signed sample event |
| POST | `/webhooks/:provider/:endpointId` | HMAC | Ingest (`razorpay` or `github`) |
| GET | `/api/events?status=&endpointId=&q=&cursor=&limit=` | JWT | Keyset-paginated event list with search |
| GET | `/api/events/:id` | JWT | Event + headers + payload + every attempt |
| GET | `/api/events/stats` | JWT | Counts by status |
| GET | `/api/metrics?range=1h\|24h\|7d` | JWT | Time series by status, retry histogram, latency percentiles, endpoint health |
| POST | `/api/events/:id/replay` | JWT | Replay a `DLQ` / `RETRYING` event |
| GET | `/api/events/stream?token=` | JWT | Server-Sent Events of status changes |
| GET/PUT | `/mock-target/config`, POST `/mock-target` | — | Demo receiver (disable with `MOCK_TARGET_ENABLED=false`) |

## Design notes

- **Raw body for HMAC.** `express.json({ verify })` keeps the exact bytes in `req.rawBody`. Re-serialising `req.body` changes whitespace and key order, so the signature would no longer match. A unit test checks this.
- **`crypto.timingSafeEqual`, never `===`.** A normal string comparison stops at the first wrong character, and that timing difference can leak the expected signature. The hex is checked for length and format first, because `timingSafeEqual` throws on unequal lengths.
- **The database owns idempotency.** A read-then-write check races when the same event arrives twice at the same moment. The unique constraint makes the second insert fail atomically.
- **Insert, then enqueue.** The event row exists before the job does, so the worker always has the payload and every attempt is recorded against it.
- **Not every failure is retried.** 4xx responses (other than 408 and 429) mean the receiver rejected the request itself. They throw `UnrecoverableError` and go straight to the DLQ without wasting retries.
- **SSE over WebSockets.** Updates only flow server → browser, SSE reconnects by itself, and it works through ordinary HTTP proxies. `EventSource` can't send headers, so the stream accepts the JWT as a query parameter.
- **Rejected requests are recorded** with `idempotency_key = NULL`, so a bad request can never block a later valid delivery with the same ID.

## Project layout

```
hookbridge/
├── docker-compose.yml           # Postgres 16 + Redis 7
├── backend/src/
│   ├── server.ts · app.ts       # Express app (raw body capture), migrations on boot
│   ├── worker.ts                # BullMQ worker, backoff, DLQ
│   ├── routes/                  # auth, endpoints, webhooks, events, sse, mockTarget
│   ├── middleware/              # verifyHmac (+ tests), authJwt
│   ├── schemas/                 # razorpay.schema.ts, github.schema.ts (Zod)
│   └── db/                      # schema.sql, pool, migrate, seedDemo
├── frontend/src/
│   ├── layout/                  # app shell: sidebar, top bar (search, live status), page header
│   ├── pages/                   # Overview, Events, Endpoints, DeadLetter, Simulator (lazy-loaded routes)
│   ├── components/              # EventsTable, EventInspector, charts/, ui/ (Button, Card, Dialog, Confirm…)
│   └── lib/                     # API client, SSE live context, status + format helpers
├── postman/                     # regression collection + local environment
├── scripts/                     # simulate-5xx-load.ts (resilience test), demo-traffic.ts
└── .github/workflows/ci.yml
```
