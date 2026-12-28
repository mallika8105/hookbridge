/**
 * Generates realistic traffic for a demo: a steady stream of signed webhooks to the demo user's
 * endpoints while the simulator cycles through healthy, flaky, outage and down phases.
 * Everything goes through the real pipeline (ingest -> queue -> worker -> mock target).
 *
 *   npm run demo:traffic                 # ~4 minutes
 *   MINUTES=10 npm run demo:traffic
 */
import crypto from 'node:crypto';

const BASE = process.env.HB_URL ?? 'http://localhost:4000';
const EMAIL = process.env.DEMO_EMAIL ?? 'demo@hookbridge.local';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'hookbridge-demo-123';
const MINUTES = Number(process.env.MINUTES ?? 4);

const PHASES = [
  { name: 'healthy', config: { mode: 'ok' } },
  { name: 'flaky (30% 503)', config: { mode: 'random', failRate: 0.3, failStatus: 503 } },
  { name: 'transient outage (first 2 attempts fail)', config: { mode: 'fail_first_n', failFirstN: 2, failStatus: 502 } },
  { name: 'healthy', config: { mode: 'ok' } },
  { name: 'down (always 503)', config: { mode: 'always_fail', failStatus: 503 } },
  { name: 'healthy', config: { mode: 'ok' } },
];

const RZP_EVENTS = ['payment.captured', 'payment.failed', 'order.paid', 'refund.processed', 'payment.authorized'];
const GH_EVENTS: [string, string | undefined][] = [['push', undefined], ['pull_request', 'opened'], ['pull_request', 'closed'], ['issues', 'opened'], ['release', 'published']];

async function call(path: string, init: RequestInit & { token?: string } = {}) {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json');
  if (init.token) headers.set('authorization', `Bearer ${init.token}`);
  const res = await fetch(BASE + path, { ...init, headers });
  return res.json() as Promise<any>;
}

const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function sendOne(ep: { id: number; provider: string; secret: string }) {
  const id = crypto.randomUUID();
  let body: unknown;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (ep.provider === 'razorpay') {
    body = { entity: 'event', account_id: 'acc_DemoStore01', event: pick(RZP_EVENTS), contains: ['payment'], payload: { payment: { entity: { id: `pay_${id.slice(0, 14)}`, amount: 100 * (99 + Math.floor(Math.random() * 4900)), currency: 'INR' } } }, created_at: Math.floor(Date.now() / 1000) };
    headers['x-razorpay-event-id'] = `evt_${id.replace(/-/g, '').slice(0, 14)}`;
  } else {
    const [event, action] = pick(GH_EVENTS);
    body = { ...(action ? { action } : {}), repository: { id: 7311, full_name: 'demo-org/storefront' }, sender: { login: pick(['asha-dev', 'ravi-k', 'meera-s']), id: 42 } };
    headers['x-github-event'] = event;
    headers['x-github-delivery'] = id;
  }
  const raw = JSON.stringify(body);
  const hex = crypto.createHmac('sha256', ep.secret).update(raw).digest('hex');
  // ~4% of requests carry a bad signature, as a misconfigured sender would.
  const sig = Math.random() < 0.04 ? 'f'.repeat(64) : hex;
  if (ep.provider === 'razorpay') headers['x-razorpay-signature'] = sig;
  else headers['x-hub-signature-256'] = `sha256=${sig}`;
  await fetch(`${BASE}/webhooks/${ep.provider}/${ep.id}`, { method: 'POST', headers, body: raw });
}

const { token } = await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: EMAIL, password: PASSWORD }) });
if (!token) throw new Error('demo login failed - run `npm run seed:demo` in backend/ first');
const endpoints = (await call('/api/endpoints', { token })).endpoints.filter((e: any) => e.isActive);
if (!endpoints.length) throw new Error('demo user has no active endpoints');

const phaseMs = (MINUTES * 60_000) / PHASES.length;
const end = Date.now() + MINUTES * 60_000;
let sent = 0;
for (const phase of PHASES) {
  await call('/mock-target/config', { method: 'PUT', body: JSON.stringify({ alwaysFailKeys: [], ...phase.config }) });
  console.log(`[demo] ${phase.name}`);
  const phaseEnd = Math.min(end, Date.now() + phaseMs);
  while (Date.now() < phaseEnd) {
    try {
      await sendOne(pick(endpoints));
      sent++;
    } catch {
      // API restarting or briefly unreachable: keep the demo running instead of crashing.
      console.warn('[demo] API unreachable, retrying in 3 s');
      await sleep(3000);
    }
    await sleep(600 + Math.random() * 1400);
  }
}
await call('/mock-target/config', { method: 'PUT', body: JSON.stringify({ mode: 'ok' }) });
console.log(`[demo] done: ${sent} webhooks sent`);
