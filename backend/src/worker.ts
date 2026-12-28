import { UnrecoverableError, Worker, type Job } from 'bullmq';
import { config } from './config.js';
import { pool } from './db/pool.js';
import { createRedis, publishUpdate } from './lib/redis.js';
import { DELIVERY_QUEUE, dlqQueue, type DeliveryJob } from './lib/queue.js';
import { computeSignature } from './middleware/verifyHmac.js';

interface EventRow {
  id: number;
  endpoint_id: number;
  user_id: number;
  idempotency_key: string;
  event_type: string | null;
  payload_json: unknown;
  status: string;
  target_url: string;
  secret: string;
  is_active: boolean;
}

const MAX_BODY = 2048;

/** 4xx means the target rejected the request itself: retrying will not help (except 408/429). */
function isRetryableStatus(status: number): boolean {
  return status >= 500 || status === 408 || status === 429;
}

async function deliver(job: Job<DeliveryJob>): Promise<{ httpStatus: number; latencyMs: number }> {
  const { rows } = await pool.query<EventRow>(
    `SELECT e.id, e.endpoint_id, ep.user_id, e.idempotency_key, e.event_type, e.payload_json, e.status,
            ep.target_url, ep.secret, ep.is_active
       FROM webhook_events e JOIN endpoints ep ON ep.id = e.endpoint_id
      WHERE e.id = $1`,
    [job.data.eventId],
  );
  const event = rows[0];
  if (!event) throw new UnrecoverableError(`event ${job.data.eventId} no longer exists`);
  if (event.status === 'DELIVERED') return { httpStatus: 200, latencyMs: 0 }; // already done (duplicate job)
  if (!event.is_active) throw new UnrecoverableError('endpoint is disabled');

  // Attempt numbers keep counting across manual replays, so the history reads 1..N.
  const { rows: counted } = await pool.query<{ attempts: number }>(
    'UPDATE webhook_events SET attempts = attempts + 1, updated_at = NOW() WHERE id = $1 RETURNING attempts',
    [event.id],
  );
  const attemptNumber = counted[0]!.attempts;

  const body = JSON.stringify(event.payload_json);
  const started = performance.now();
  let httpStatus: number | null = null;
  let responseBody: string | null = null;
  let errorMessage: string | null = null;

  try {
    const res = await fetch(event.target_url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'HookBridge/0.1',
        'x-hookbridge-event-id': String(event.id),
        'x-hookbridge-idempotency-key': event.idempotency_key,
        'x-hookbridge-event-type': event.event_type ?? '',
        'x-hookbridge-attempt': String(attemptNumber),
        // Lets the downstream service verify the relay the same way we verified the provider.
        'x-hookbridge-signature': `sha256=${computeSignature(event.secret, body)}`,
      },
      body,
      signal: AbortSignal.timeout(config.deliveryTimeoutMs),
    });
    httpStatus = res.status;
    responseBody = (await res.text()).slice(0, MAX_BODY);
  } catch (err) {
    const e = err as Error;
    // undici hides the useful part (ECONNREFUSED, ENOTFOUND, ...) in err.cause
    const cause = (e as Error & { cause?: { code?: string; message?: string } }).cause;
    errorMessage =
      e.name === 'TimeoutError'
        ? `timeout after ${config.deliveryTimeoutMs} ms`
        : cause?.code
          ? `${cause.code}: could not reach ${event.target_url}`
          : `${e.name}: ${cause?.message ?? e.message}`;
  }
  const latencyMs = Math.round(performance.now() - started);

  await pool.query(
    `INSERT INTO delivery_attempts (event_id, attempt_number, http_status, latency_ms, response_body, error_message)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [event.id, attemptNumber, httpStatus, latencyMs, responseBody, errorMessage],
  );

  const base = { userId: event.user_id, eventId: event.id, endpointId: event.endpoint_id, attempts: attemptNumber, eventType: event.event_type, httpStatus, latencyMs };

  if (httpStatus !== null && httpStatus >= 200 && httpStatus < 300) {
    await pool.query(`UPDATE webhook_events SET status = 'DELIVERED', updated_at = NOW() WHERE id = $1`, [event.id]);
    await publishUpdate({ ...base, status: 'DELIVERED' });
    return { httpStatus, latencyMs };
  }

  const reason = errorMessage ?? `target responded ${httpStatus}`;
  if (httpStatus !== null && !isRetryableStatus(httpStatus)) {
    throw new UnrecoverableError(`${reason} (not retryable)`);
  }

  await pool.query(`UPDATE webhook_events SET status = 'RETRYING', updated_at = NOW() WHERE id = $1`, [event.id]);
  await publishUpdate({ ...base, status: 'RETRYING', error: reason });
  throw new Error(reason); // BullMQ schedules the next attempt with exponential backoff
}

async function moveToDlq(job: Job<DeliveryJob>, err: Error): Promise<void> {
  const { rows } = await pool.query<{ id: number; endpoint_id: number; user_id: number; attempts: number; event_type: string | null }>(
    `UPDATE webhook_events e SET status = 'DLQ', updated_at = NOW()
       FROM endpoints ep
      WHERE e.id = $1 AND ep.id = e.endpoint_id
      RETURNING e.id, e.endpoint_id, ep.user_id, e.attempts, e.event_type`,
    [job.data.eventId],
  );
  const ev = rows[0];
  await dlqQueue.add('dead', { eventId: job.data.eventId, reason: err.message }, { jobId: `dlq-${job.id}` });
  if (ev) {
    await publishUpdate({ userId: ev.user_id, eventId: ev.id, endpointId: ev.endpoint_id, status: 'DLQ', attempts: ev.attempts, eventType: ev.event_type, error: err.message });
  }
  console.warn(`[worker] event ${job.data.eventId} -> DLQ after ${job.attemptsMade} attempts: ${err.message}`);
}

export function startWorker() {
  const worker = new Worker<DeliveryJob>(DELIVERY_QUEUE, deliver, {
    connection: createRedis(),
    concurrency: config.workerConcurrency,
  });

  worker.on('failed', (job, err) => {
    if (!job) return;
    const exhausted = job.attemptsMade >= (job.opts.attempts ?? 1) || err.name === 'UnrecoverableError';
    if (exhausted) {
      moveToDlq(job, err).catch((e) => console.error('[worker] DLQ bookkeeping failed', e));
    }
  });
  worker.on('error', (err) => console.error('[worker] error', err));

  console.log(`[worker] consuming "${DELIVERY_QUEUE}" (concurrency ${config.workerConcurrency}, ${config.deliveryAttempts} attempts, ${config.backoffDelayMs} ms exponential backoff)`);
  return worker;
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const worker = startWorker();
  const shutdown = async () => {
    console.log('[worker] shutting down');
    await worker.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
