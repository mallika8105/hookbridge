import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireAuth } from '../middleware/authJwt.js';

/** range -> [window, bucket width] */
const RANGES = {
  '1h': { window: '1 hour', bucket: '1 minute' },
  '24h': { window: '24 hours', bucket: '1 hour' },
  '7d': { window: '7 days', bucket: '6 hours' },
} as const;

const query = z.object({ range: z.enum(['1h', '24h', '7d']).default('24h') });

export const metricsRouter = Router();
metricsRouter.use(requireAuth());

/** Aggregates for the overview dashboard, all scoped to the caller's endpoints. */
metricsRouter.get('/', async (req, res) => {
  const { range } = query.parse(req.query);
  const { window, bucket } = RANGES[range];
  const userId = req.user!.id;

  const [series, totals, attempts, latency, endpoints] = await Promise.all([
    // Events received per bucket, split by their current status. generate_series fills empty buckets with zeros.
    pool.query(
      `WITH buckets AS (
         SELECT generate_series(date_bin($2::interval, NOW() - $3::interval, TIMESTAMPTZ '2000-01-01'),
                                NOW(), $2::interval) AS bucket
       ),
       ev AS (
         SELECT date_bin($2::interval, e.created_at, TIMESTAMPTZ '2000-01-01') AS bucket, e.status
           FROM webhook_events e JOIN endpoints ep ON ep.id = e.endpoint_id
          WHERE ep.user_id = $1 AND e.created_at > NOW() - $3::interval
       )
       SELECT b.bucket,
              COUNT(ev.status) FILTER (WHERE ev.status = 'DELIVERED')::int AS delivered,
              COUNT(ev.status) FILTER (WHERE ev.status IN ('RECEIVED', 'RETRYING'))::int AS in_flight,
              COUNT(ev.status) FILTER (WHERE ev.status = 'DLQ')::int AS dlq,
              COUNT(ev.status) FILTER (WHERE ev.status = 'REJECTED')::int AS rejected
         FROM buckets b LEFT JOIN ev ON ev.bucket = b.bucket
        GROUP BY b.bucket ORDER BY b.bucket`,
      [userId, bucket, window],
    ),
    pool.query<{ status: string; count: number }>(
      `SELECT e.status, COUNT(*)::int AS count
         FROM webhook_events e JOIN endpoints ep ON ep.id = e.endpoint_id
        WHERE ep.user_id = $1 AND e.created_at > NOW() - $2::interval
        GROUP BY e.status`,
      [userId, window],
    ),
    // How many attempts delivered events needed: the shape of the retry curve.
    pool.query<{ attempts: number; count: number }>(
      `SELECT e.attempts, COUNT(*)::int AS count
         FROM webhook_events e JOIN endpoints ep ON ep.id = e.endpoint_id
        WHERE ep.user_id = $1 AND e.status = 'DELIVERED' AND e.created_at > NOW() - $2::interval
        GROUP BY e.attempts ORDER BY e.attempts`,
      [userId, window],
    ),
    pool.query(
      `SELECT COUNT(*)::int AS attempts,
              ROUND(PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY a.latency_ms)::numeric, 1)::float AS p50,
              ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY a.latency_ms)::numeric, 1)::float AS p95,
              ROUND(PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY a.latency_ms)::numeric, 1)::float AS p99,
              COUNT(*) FILTER (WHERE a.http_status BETWEEN 200 AND 299)::int AS succeeded
         FROM delivery_attempts a
         JOIN webhook_events e ON e.id = a.event_id
         JOIN endpoints ep ON ep.id = e.endpoint_id
        WHERE ep.user_id = $1 AND a.attempted_at > NOW() - $2::interval`,
      [userId, window],
    ),
    pool.query(
      `SELECT ep.id, ep.name, ep.provider, ep.is_active,
              COUNT(e.id)::int AS total,
              COUNT(e.id) FILTER (WHERE e.status = 'DELIVERED')::int AS delivered,
              COUNT(e.id) FILTER (WHERE e.status = 'DLQ')::int AS dlq,
              COUNT(e.id) FILTER (WHERE e.status = 'REJECTED')::int AS rejected,
              MAX(e.created_at) AS last_event_at
         FROM endpoints ep
         LEFT JOIN webhook_events e ON e.endpoint_id = ep.id AND e.created_at > NOW() - $2::interval
        WHERE ep.user_id = $1
        GROUP BY ep.id ORDER BY total DESC, ep.id DESC`,
      [userId, window],
    ),
  ]);

  res.json({
    range,
    bucket,
    series: series.rows,
    counts: Object.fromEntries(totals.rows.map((r) => [r.status, r.count])),
    attemptsHistogram: attempts.rows,
    latency: latency.rows[0],
    endpoints: endpoints.rows,
  });
});
