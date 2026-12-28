/**
 * Load test for transient-5xx resilience.
 *
 * Sends N correctly signed Razorpay webhooks while the built-in mock target returns 503 on a
 * random share of *attempts* (transient upstream failures) and fails one chosen event permanently.
 * Then waits for every event to settle and prints a delivery report.
 *
 *   npm run load:5xx                      # 500 events, 30% failure rate
 *   EVENTS=1000 FAIL_RATE=0.4 npm run load:5xx
 *
 * Requires the API and the worker to be running (see README).
 */
import crypto from 'node:crypto';

const BASE = process.env.HB_URL ?? 'http://localhost:4000';
const EVENTS = Number(process.env.EVENTS ?? 500);
const FAIL_RATE = Number(process.env.FAIL_RATE ?? 0.3);
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 25);
const SETTLE_TIMEOUT_MS = Number(process.env.SETTLE_TIMEOUT_MS ?? 240_000);

type Json = Record<string, any>;

async function call(path: string, init: RequestInit & { token?: string } = {}): Promise<Json> {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json');
  if (init.token) headers.set('authorization', `Bearer ${init.token}`);
  const res = await fetch(BASE + path, { ...init, headers });
  const body = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} -> ${res.status} ${JSON.stringify(body)}`);
  return body;
}

const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] ?? 0;

async function main() {
  const runId = Date.now().toString(36);
  const poisonKey = `load-${runId}-poison`;
  console.log(`HookBridge transient-5xx load test  (run ${runId})`);
  console.log(`target ${BASE} · ${EVENTS} events · mock target fails ${Math.round(FAIL_RATE * 100)}% of attempts · 1 permanently failing event\n`);

  const { token } = await call('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: `load-${runId}@hookbridge.local`, password: crypto.randomBytes(12).toString('hex') }),
  });
  // Ask the API where its mock target lives: inside containers it is not localhost.
  const { mockTargetUrl } = await call('/api/meta');
  if (!mockTargetUrl) throw new Error('mock target is disabled on this server (MOCK_TARGET_ENABLED=false)');
  const { endpoint } = await call('/api/endpoints', {
    method: 'POST',
    token,
    body: JSON.stringify({ name: `load-${runId}`, provider: 'razorpay', targetUrl: mockTargetUrl }),
  });
  await call('/mock-target/reset', { method: 'POST' });
  await call('/mock-target/config', {
    method: 'PUT',
    body: JSON.stringify({ mode: 'random', failRate: FAIL_RATE, failStatus: 503, alwaysFailKeys: [poisonKey] }),
  });

  // ---- send ---------------------------------------------------------------
  const ingestLatency: number[] = [];
  const ingestStatus = new Map<number, number>();
  const started = performance.now();
  let next = 0;
  async function sender() {
    while (next < EVENTS) {
      const i = next++;
      const key = i === Math.floor(EVENTS / 2) ? poisonKey : `load-${runId}-${i}`;
      const raw = JSON.stringify({
        entity: 'event',
        account_id: 'acc_LoadTest',
        event: 'payment.captured',
        contains: ['payment'],
        payload: { payment: { entity: { id: `pay_${runId}_${i}`, amount: 1000 + i, currency: 'INR' } } },
        created_at: Math.floor(Date.now() / 1000),
      });
      const t0 = performance.now();
      const res = await fetch(`${BASE}/webhooks/razorpay/${endpoint.id}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-razorpay-event-id': key,
          'x-razorpay-signature': crypto.createHmac('sha256', endpoint.secret).update(raw).digest('hex'),
        },
        body: raw,
      });
      await res.arrayBuffer();
      ingestLatency.push(performance.now() - t0);
      ingestStatus.set(res.status, (ingestStatus.get(res.status) ?? 0) + 1);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, sender));
  const sendMs = performance.now() - started;
  console.log(`sent ${EVENTS} webhooks in ${(sendMs / 1000).toFixed(1)} s · ingest responses ${JSON.stringify(Object.fromEntries(ingestStatus))}`);

  // ---- wait for every event to reach a terminal state -------------------------
  let counts: Json = {};
  const deadline = Date.now() + SETTLE_TIMEOUT_MS;
  process.stdout.write('waiting for retries to settle');
  while (Date.now() < deadline) {
    counts = (await call('/api/events/stats', { token })).counts;
    const pending = (counts.RECEIVED ?? 0) + (counts.RETRYING ?? 0);
    if (pending === 0) break;
    process.stdout.write('.');
    await new Promise((r) => setTimeout(r, 2000));
  }
  const settleMs = performance.now() - started;
  console.log('\n');

  // ---- collect per-event attempt counts ------------------------------------------
  const events: Json[] = [];
  let cursor: number | null = null;
  do {
    const page: Json = await call(`/api/events?limit=200${cursor ? `&cursor=${cursor}` : ''}`, { token });
    events.push(...page.events);
    cursor = page.nextCursor;
  } while (cursor);

  const delivered = events.filter((e) => e.status === 'DELIVERED');
  const dlq = events.filter((e) => e.status === 'DLQ');
  const pending = events.filter((e) => e.status === 'RECEIVED' || e.status === 'RETRYING');
  const firstTry = delivered.filter((e) => e.attempts === 1).length;
  const totalAttempts = events.reduce((n, e) => n + e.attempts, 0);
  const histogram = new Map<number, number>();
  for (const e of delivered) histogram.set(e.attempts, (histogram.get(e.attempts) ?? 0) + 1);
  const mock = (await call('/mock-target/config')).stats;
  const lat = [...ingestLatency].sort((a, b) => a - b);
  const pct = (n: number) => ((n / EVENTS) * 100).toFixed(1);

  const line = '─'.repeat(58);
  console.log(line);
  console.log(' HookBridge delivery report');
  console.log(line);
  console.log(` webhooks sent                       ${EVENTS}`);
  console.log(` accepted (202)                      ${ingestStatus.get(202) ?? 0}`);
  console.log(` delivered                           ${delivered.length}  (${pct(delivered.length)}%)`);
  console.log(`   on first attempt                  ${firstTry}`);
  console.log(`   recovered by retry                ${delivered.length - firstTry}`);
  console.log(` isolated in DLQ                     ${dlq.length}  ${dlq.map((e) => e.idempotency_key).join(', ')}`);
  console.log(` still pending (timeout)             ${pending.length}`);
  console.log(` delivery attempts made              ${totalAttempts}  (mock target: ${mock.ok} ok / ${mock.failed} x 503)`);
  console.log(` attempts needed when delivered      ${[...histogram.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}:${v}`).join('  ')}`);
  console.log(` ingest latency p50 / p95 / max      ${percentile(lat, 50).toFixed(0)} / ${percentile(lat, 95).toFixed(0)} / ${lat.at(-1)!.toFixed(0)} ms`);
  console.log(` time to settle all events           ${(settleMs / 1000).toFixed(1)} s`);
  console.log(line);

  await call('/mock-target/reset', { method: 'POST' });
  if (pending.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
