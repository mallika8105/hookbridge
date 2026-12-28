import { Queue } from 'bullmq';
import { config } from '../config.js';
import { createRedis } from './redis.js';

export const DELIVERY_QUEUE = 'webhook-delivery';
export const DLQ_QUEUE = 'webhook-dlq';

export interface DeliveryJob {
  eventId: number;
}

const connection = createRedis();

export const deliveryQueue = new Queue<DeliveryJob>(DELIVERY_QUEUE, {
  connection,
  defaultJobOptions: {
    attempts: config.deliveryAttempts,
    backoff: { type: 'exponential', delay: config.backoffDelayMs },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 },
  },
});

/** Parking lot for events that exhausted every retry; drained by manual replay. */
export const dlqQueue = new Queue<DeliveryJob & { reason: string }>(DLQ_QUEUE, { connection });

export async function enqueueDelivery(eventId: number, jobIdSuffix = ''): Promise<void> {
  await deliveryQueue.add('deliver', { eventId }, { jobId: `evt-${eventId}${jobIdSuffix}` });
}
