import { Router, type Response } from 'express';
import { requireAuth } from '../middleware/authJwt.js';
import { createRedis, UPDATES_CHANNEL, type EventUpdate } from '../lib/redis.js';

/** userId -> open SSE responses (a user may have several tabs open). */
const clients = new Map<number, Set<Response>>();
let subscribed = false;

/**
 * One Redis subscriber per API process. The worker publishes status changes,
 * so updates reach the browser no matter which process did the delivery.
 */
function ensureSubscriber() {
  if (subscribed) return;
  subscribed = true;
  const sub = createRedis();
  sub.subscribe(UPDATES_CHANNEL).catch((err) => console.error('[sse] subscribe failed', err));
  sub.on('message', (_channel, message) => {
    let update: EventUpdate;
    try {
      update = JSON.parse(message) as EventUpdate;
    } catch {
      return;
    }
    const conns = clients.get(update.userId);
    if (!conns) return;
    const { userId: _omit, ...data } = update;
    for (const res of conns) res.write(`event: event-update\ndata: ${JSON.stringify(data)}\n\n`);
  });
}

export const sseRouter = Router();

// EventSource cannot send an Authorization header, so the JWT may come as ?token=.
sseRouter.get('/', requireAuth({ allowQueryToken: true }), (req, res) => {
  ensureSubscriber();
  const userId = req.user!.id;

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // stop nginx-style proxies from buffering the stream
  });
  res.write(`retry: 3000\nevent: ready\ndata: ${JSON.stringify({ userId })}\n\n`);

  let set = clients.get(userId);
  if (!set) clients.set(userId, (set = new Set()));
  set.add(res);

  // Comment lines keep idle connections from being closed by proxies/load balancers.
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    set!.delete(res);
    if (set!.size === 0) clients.delete(userId);
  });
});

export function sseClientCount(): number {
  let n = 0;
  for (const s of clients.values()) n += s.size;
  return n;
}
