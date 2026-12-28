-- HookBridge schema (idempotent: safe to run on every boot)

CREATE TABLE IF NOT EXISTS users (
  id            BIGSERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS endpoints (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL DEFAULT 'default',
  provider    TEXT NOT NULL CHECK (provider IN ('razorpay', 'github')),
  secret      TEXT NOT NULL,
  target_url  TEXT NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS endpoints_user_idx ON endpoints(user_id);

DO $$ BEGIN
  CREATE TYPE event_status AS ENUM ('RECEIVED', 'DELIVERED', 'RETRYING', 'DLQ', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS webhook_events (
  id               BIGSERIAL PRIMARY KEY,
  endpoint_id      BIGINT NOT NULL REFERENCES endpoints(id) ON DELETE CASCADE,
  provider         TEXT NOT NULL,
  -- NULL for rejected requests (bad signature / schema), so they never block a later valid delivery
  idempotency_key  TEXT,
  event_type       TEXT,
  headers_json     JSONB NOT NULL DEFAULT '{}'::jsonb,
  payload_json     JSONB,
  status           event_status NOT NULL DEFAULT 'RECEIVED',
  attempts         INT NOT NULL DEFAULT 0,
  rejection_reason TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT webhook_events_provider_idem_uniq UNIQUE (provider, idempotency_key)
);
CREATE INDEX IF NOT EXISTS webhook_events_endpoint_created_idx ON webhook_events(endpoint_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS webhook_events_status_idx ON webhook_events(status);

CREATE TABLE IF NOT EXISTS delivery_attempts (
  id             BIGSERIAL PRIMARY KEY,
  event_id       BIGINT NOT NULL REFERENCES webhook_events(id) ON DELETE CASCADE,
  attempt_number INT NOT NULL,
  http_status    INT,
  latency_ms     INT NOT NULL,
  response_body  TEXT,
  error_message  TEXT,
  attempted_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS delivery_attempts_event_idx ON delivery_attempts(event_id, attempt_number);
