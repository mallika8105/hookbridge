import { z } from 'zod';

/** Razorpay webhook envelope: https://razorpay.com/docs/webhooks/ */
export const razorpayWebhookSchema = z.object({
  entity: z.literal('event'),
  account_id: z.string().min(1),
  event: z.string().regex(/^[a-z_]+\.[a-z_.]+$/, 'event must look like payment.captured'),
  contains: z.array(z.string()),
  payload: z.record(z.string(), z.unknown()),
  created_at: z.number().int().positive(),
});

export type RazorpayWebhook = z.infer<typeof razorpayWebhookSchema>;
