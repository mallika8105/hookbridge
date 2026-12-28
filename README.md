# HookBridge

Webhook relay, retry and payload debugger. Receives signed webhooks (Razorpay, GitHub), verifies them, queues delivery to your target URL with exponential-backoff retries and a dead-letter queue, and streams every attempt live to a React dashboard.

> Work in progress — full docs coming as the build lands.

## Quick start (infra)

```bash
podman compose up -d   # or: docker compose up -d
```

Postgres is exposed on `localhost:5442`, Redis on `localhost:6390`.
