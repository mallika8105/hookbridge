import { Router } from 'express';
import { z } from 'zod';

/**
 * A built-in receiver to demo and load-test delivery without a real downstream service.
 *
 * modes:
 *  ok           -> 200
 *  fail_first_n -> failStatus for the first N attempts of each event, then 200 (transient outage)
 *  random       -> failStatus with probability failRate on every attempt (flaky upstream)
 *  slow         -> 200 after latencyMs (timeout / latency testing)
 *  always_fail  -> failStatus every time (drives events into the DLQ)
 * alwaysFailKeys forces a permanent failure for specific idempotency keys in any mode.
 */
const configSchema = z.object({
  mode: z.enum(['ok', 'fail_first_n', 'random', 'slow', 'always_fail']).default('ok'),
  failFirstN: z.number().int().min(0).max(20).default(2),
  failRate: z.number().min(0).max(1).default(0.3),
  failStatus: z.union([z.literal(500), z.literal(502), z.literal(503), z.literal(504)]).default(503),
  latencyMs: z.number().int().min(0).max(30_000).default(1500),
  alwaysFailKeys: z.array(z.string()).max(1000).default([]),
});

export type MockTargetConfig = z.infer<typeof configSchema>;

let current: MockTargetConfig = configSchema.parse({});
const attemptsByKey = new Map<string, number>();
const stats = { received: 0, ok: 0, failed: 0 };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const mockTargetRouter = Router();

mockTargetRouter.get('/config', (_req, res) => {
  res.json({ config: current, stats, trackedKeys: attemptsByKey.size });
});

mockTargetRouter.put('/config', (req, res) => {
  current = configSchema.parse({ ...current, ...req.body });
  res.json({ config: current });
});

mockTargetRouter.post('/reset', (_req, res) => {
  current = configSchema.parse({});
  attemptsByKey.clear();
  Object.assign(stats, { received: 0, ok: 0, failed: 0 });
  res.json({ config: current, stats });
});

mockTargetRouter.post('/', async (req, res) => {
  stats.received += 1;
  const key = req.header('x-hookbridge-idempotency-key') ?? req.header('x-hookbridge-event-id') ?? 'anonymous';
  const attempt = (attemptsByKey.get(key) ?? 0) + 1;
  attemptsByKey.set(key, attempt);

  const fail = (reason: string) => {
    stats.failed += 1;
    res.status(current.failStatus).json({ ok: false, reason, attempt });
  };

  if (current.alwaysFailKeys.includes(key)) return fail('key configured to always fail');

  switch (current.mode) {
    case 'always_fail':
      return fail('always_fail mode');
    case 'fail_first_n':
      if (attempt <= current.failFirstN) return fail(`failing attempt ${attempt}/${current.failFirstN}`);
      break;
    case 'random':
      if (Math.random() < current.failRate) return fail(`random failure (rate ${current.failRate})`);
      break;
    case 'slow':
      await sleep(current.latencyMs);
      break;
    case 'ok':
      break;
  }
  stats.ok += 1;
  res.status(200).json({ ok: true, attempt });
});
