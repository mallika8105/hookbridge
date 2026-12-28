import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireAuth } from '../middleware/authJwt.js';
import { HttpError } from '../lib/http.js';
import { dlqQueue, enqueueDelivery } from '../lib/queue.js';
import { publishUpdate } from '../lib/redis.js';

const listQuery = z.object({
  status: z.enum(['RECEIVED', 'DELIVERED', 'RETRYING', 'DLQ', 'REJECTED']).optional(),
  endpointId: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  // keyset cursor: id of the last row of the previous page (ids are monotonic with created_at)
  cursor: z.coerce.number().int().positive().optional(),
  /** search: an event id, or part of an idempotency key / event type */
  q: z.string().trim().max(200).optional(),
});
const idParam = z.object({ id: z.coerce.number().int().positive() });

export const eventsRouter = Router();
eventsRouter.use(requireAuth());

eventsRouter.get('/', async (req, res) => {
  const q = listQuery.parse(req.query);
  const { rows } = await pool.query(
    `SELECT e.id, e.endpoint_id, ep.name AS endpoint_name, e.provider, e.idempotency_key, e.event_type, e.status, e.attempts,
            e.rejection_reason, e.created_at, e.updated_at,
            la.http_status AS last_http_status, la.latency_ms AS last_latency_ms
       FROM webhook_events e
       JOIN endpoints ep ON ep.id = e.endpoint_id
       LEFT JOIN LATERAL (
         SELECT http_status, latency_ms FROM delivery_attempts
          WHERE event_id = e.id ORDER BY attempt_number DESC LIMIT 1
       ) la ON TRUE
      WHERE ep.user_id = $1
        AND ($2::event_status IS NULL OR e.status = $2)
        AND ($3::bigint IS NULL OR e.endpoint_id = $3)
        AND ($4::bigint IS NULL OR e.id < $4)
        AND ($6::text IS NULL
             OR e.id::text = $6
             OR e.idempotency_key ILIKE '%' || $6 || '%'
             OR e.event_type ILIKE '%' || $6 || '%')
      ORDER BY e.id DESC
      LIMIT $5`,
    [req.user!.id, q.status ?? null, q.endpointId ?? null, q.cursor ?? null, q.limit + 1, q.q || null],
  );
  const hasMore = rows.length > q.limit;
  const page = hasMore ? rows.slice(0, q.limit) : rows;
  res.json({ events: page, nextCursor: hasMore ? page[page.length - 1].id : null });
});

eventsRouter.get('/stats', async (req, res) => {
  const { rows } = await pool.query<{ status: string; count: number }>(
    `SELECT e.status, COUNT(*)::int AS count
       FROM webhook_events e JOIN endpoints ep ON ep.id = e.endpoint_id
      WHERE ep.user_id = $1 GROUP BY e.status`,
    [req.user!.id],
  );
  const counts = Object.fromEntries(rows.map((r) => [r.status, r.count]));
  res.json({ counts });
});

eventsRouter.get('/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { rows } = await pool.query(
    `SELECT e.*, ep.target_url, ep.name AS endpoint_name
       FROM webhook_events e JOIN endpoints ep ON ep.id = e.endpoint_id
      WHERE e.id = $1 AND ep.user_id = $2`,
    [id, req.user!.id],
  );
  if (!rows[0]) throw new HttpError(404, 'Event not found');
  const { rows: attempts } = await pool.query(
    'SELECT * FROM delivery_attempts WHERE event_id = $1 ORDER BY attempt_number',
    [id],
  );
  res.json({ event: rows[0], attempts });
});

/** Manual replay for DLQ events (or stuck RETRYING ones): gets a fresh set of retries. */
eventsRouter.post('/:id/replay', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { rows } = await pool.query<{ id: number; endpoint_id: number; user_id: number; attempts: number; event_type: string | null }>(
    `UPDATE webhook_events e SET status = 'RECEIVED', updated_at = NOW()
       FROM endpoints ep
      WHERE e.id = $1 AND ep.id = e.endpoint_id AND ep.user_id = $2 AND e.status IN ('DLQ', 'RETRYING')
      RETURNING e.id, e.endpoint_id, ep.user_id, e.attempts, e.event_type`,
    [id, req.user!.id],
  );
  const ev = rows[0];
  if (!ev) throw new HttpError(409, 'Only DLQ or RETRYING events owned by you can be replayed');

  await enqueueDelivery(ev.id, `-replay-${Date.now()}`);
  const dlqJobs = await dlqQueue.getJobs(['waiting', 'delayed']);
  await Promise.all(dlqJobs.filter((j) => j.data.eventId === ev.id).map((j) => j.remove()));
  await publishUpdate({ userId: ev.user_id, eventId: ev.id, endpointId: ev.endpoint_id, status: 'RECEIVED', attempts: ev.attempts, eventType: ev.event_type });
  res.status(202).json({ replayed: true, eventId: ev.id });
});
