import { Redis } from 'ioredis';
import { config } from '../config.js';

/** BullMQ requires maxRetriesPerRequest: null on its connections. */
export function createRedis(): Redis {
  return new Redis(config.redisUrl, { maxRetriesPerRequest: null });
}

export const UPDATES_CHANNEL = 'webhook:updates';

let publisher: Redis | undefined;

export interface EventUpdate {
  userId: number;
  eventId: number;
  endpointId: number;
  status: 'RECEIVED' | 'DELIVERED' | 'RETRYING' | 'DLQ' | 'REJECTED';
  attempts: number;
  eventType?: string | null;
  httpStatus?: number | null;
  latencyMs?: number | null;
  error?: string | null;
  at: string;
}

/** Fan-out of status changes: worker/API publish, every API instance relays to its SSE clients. */
export async function publishUpdate(update: Omit<EventUpdate, 'at'>): Promise<void> {
  publisher ??= createRedis();
  await publisher.publish(UPDATES_CHANNEL, JSON.stringify({ ...update, at: new Date().toISOString() }));
}
