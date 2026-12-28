import { Router, type Request } from 'express';
import { z } from 'zod';
import { pool, isUniqueViolation } from '../db/pool.js';
import { SIGNATURE_HEADER, verifySignature, type Provider } from '../middleware/verifyHmac.js';
import { razorpayWebhookSchema } from '../schemas/razorpay.schema.js';
import { githubEventHeader, githubWebhookSchema } from '../schemas/github.schema.js';
import { enqueueDelivery } from '../lib/queue.js';
import { publishUpdate } from '../lib/redis.js';

const params = z.object({
  provider: z.enum(['razorpay', 'github']),
  endpointId: z.coerce.number().int().positive(),
});

/** Provider delivery id first, generic header as fallback. */
function idempotencyKey(provider: Provider, req: Request): string | undefined {
  const providerHeader = provider === 'razorpay' ? 'x-razorpay-event-id' : 'x-github-delivery';
  return req.header(providerHeader) ?? req.header('x-idempotency-key') ?? undefined;
}

/** Headers worth keeping for the inspector; never store auth headers. */
function pickHeaders(req: Request): Record<string, string> {
  const keep: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (k === 'authorization' || k === 'cookie') continue;
    if (typeof v === 'string') keep[k] = v;
  }
  return keep;
}

export const webhooksRouter = Router();

webhooksRouter.post('/:provider/:endpointId', async (req, res) => {
  const parsedParams = params.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(404).json({ error: 'Unknown provider or endpoint' });
    return;
  }
  const { provider, endpointId } = parsedParams.data;

  const { rows } = await pool.query<{ id: number; user_id: number; secret: string; is_active: boolean }>(
    'SELECT id, user_id, secret, is_active FROM endpoints WHERE id = $1 AND provider = $2',
    [endpointId, provider],
  );
  const endpoint = rows[0];
  if (!endpoint || !endpoint.is_active) {
    res.status(404).json({ error: 'Unknown provider or endpoint' });
    return;
  }

  const headers = pickHeaders(req);

  const reject = async (status: number, reason: string, details?: unknown) => {
    const { rows: ev } = await pool.query<{ id: number }>(
      `INSERT INTO webhook_events (endpoint_id, provider, headers_json, payload_json, status, rejection_reason)
       VALUES ($1, $2, $3, $4, 'REJECTED', $5) RETURNING id`,
      [endpoint.id, provider, headers, req.body && typeof req.body === 'object' ? req.body : null, reason],
    );
    await publishUpdate({ userId: endpoint.user_id, eventId: ev[0]!.id, endpointId: endpoint.id, status: 'REJECTED', attempts: 0, error: reason });
    res.status(status).json({ error: reason, details });
  };

  // 1. Authenticity: signature over the exact raw bytes.
  const sig = verifySignature(provider, endpoint.secret, req.rawBody, req.header(SIGNATURE_HEADER[provider]));
  if (!sig.ok) return reject(401, sig.reason);

  // 2. Shape: reject payloads the downstream consumer could not handle.
  let eventType: string;
  if (provider === 'razorpay') {
    const parsed = razorpayWebhookSchema.safeParse(req.body);
    if (!parsed.success) return reject(400, 'SCHEMA_VALIDATION_FAILED', parsed.error.issues);
    eventType = parsed.data.event;
  } else {
    const evHeader = githubEventHeader.safeParse(req.header('x-github-event'));
    if (!evHeader.success) return reject(400, 'MISSING_GITHUB_EVENT_HEADER');
    const parsed = githubWebhookSchema.safeParse(req.body);
    if (!parsed.success) return reject(400, 'SCHEMA_VALIDATION_FAILED', parsed.error.issues);
    eventType = parsed.data.action ? `${evHeader.data}.${parsed.data.action}` : evHeader.data;
  }

  const key = idempotencyKey(provider, req);
  if (!key) return reject(400, 'MISSING_IDEMPOTENCY_KEY');

  // 3. Idempotency: the UNIQUE(provider, idempotency_key) constraint is the source of truth,
  //    so two concurrent deliveries of the same event cannot both be enqueued.
  try {
    const { rows: inserted } = await pool.query<{ id: number }>(
      `INSERT INTO webhook_events (endpoint_id, provider, idempotency_key, event_type, headers_json, payload_json, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'RECEIVED') RETURNING id`,
      [endpoint.id, provider, key, eventType, headers, req.body],
    );
    const eventId = inserted[0]!.id;
    await enqueueDelivery(eventId);
    await publishUpdate({ userId: endpoint.user_id, eventId, endpointId: endpoint.id, status: 'RECEIVED', attempts: 0, eventType });
    res.status(202).json({ received: true, eventId });
  } catch (err) {
    if (isUniqueViolation(err)) {
      const { rows: existing } = await pool.query<{ id: number; status: string }>(
        'SELECT id, status FROM webhook_events WHERE provider = $1 AND idempotency_key = $2',
        [provider, key],
      );
      // 200 so the provider stops retrying; nothing is re-enqueued.
      res.status(200).json({ received: true, duplicate: true, eventId: existing[0]?.id, status: existing[0]?.status });
      return;
    }
    throw err;
  }
});
