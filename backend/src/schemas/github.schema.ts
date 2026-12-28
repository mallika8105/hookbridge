import { z } from 'zod';

/**
 * GitHub payloads differ per event; we validate the shared envelope and keep the rest.
 * The event name itself comes from the X-GitHub-Event header.
 */
export const githubWebhookSchema = z.looseObject({
  action: z.string().optional(),
  repository: z.looseObject({ id: z.number().int(), full_name: z.string() }).optional(),
  organization: z.looseObject({ login: z.string() }).optional(),
  sender: z.looseObject({ login: z.string(), id: z.number().int() }),
});

export const githubEventHeader = z.string().regex(/^[a-z_]+$/, 'invalid X-GitHub-Event header');

export type GithubWebhook = z.infer<typeof githubWebhookSchema>;
