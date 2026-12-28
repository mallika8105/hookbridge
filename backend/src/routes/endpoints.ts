import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireAuth } from '../middleware/authJwt.js';
import { HttpError } from '../lib/http.js';
import { config } from '../config.js';

const createBody = z.object({
  name: z.string().min(1).max(80).default('default'),
  provider: z.enum(['razorpay', 'github']),
  targetUrl: z.url({ protocol: /^https?$/ }),
  secret: z.string().min(16).max(256).optional(),
});

const updateBody = z
  .object({
    name: z.string().min(1).max(80),
    targetUrl: z.url({ protocol: /^https?$/ }),
    isActive: z.boolean(),
    rotateSecret: z.boolean(),
  })
  .partial();

const idParam = z.object({ id: z.coerce.number().int().positive() });

interface EndpointRow {
  id: number;
  name: string;
  provider: 'razorpay' | 'github';
  secret: string;
  target_url: string;
  is_active: boolean;
  created_at: Date;
}

export function toEndpointDto(row: EndpointRow) {
  return {
    id: row.id,
    name: row.name,
    provider: row.provider,
    secret: row.secret,
    targetUrl: row.target_url,
    isActive: row.is_active,
    ingestUrl: `${config.publicBaseUrl}/webhooks/${row.provider}/${row.id}`,
    createdAt: row.created_at,
  };
}

const newSecret = () => `whsec_${crypto.randomBytes(24).toString('hex')}`;

export const endpointsRouter = Router();
endpointsRouter.use(requireAuth());

endpointsRouter.get('/', async (req, res) => {
  const { rows } = await pool.query<EndpointRow>(
    'SELECT * FROM endpoints WHERE user_id = $1 ORDER BY id DESC',
    [req.user!.id],
  );
  res.json({ endpoints: rows.map(toEndpointDto) });
});

endpointsRouter.post('/', async (req, res) => {
  const body = createBody.parse(req.body);
  const { rows } = await pool.query<EndpointRow>(
    `INSERT INTO endpoints (user_id, name, provider, secret, target_url)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [req.user!.id, body.name, body.provider, body.secret ?? newSecret(), body.targetUrl],
  );
  res.status(201).json({ endpoint: toEndpointDto(rows[0]!) });
});

endpointsRouter.get('/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { rows } = await pool.query<EndpointRow>('SELECT * FROM endpoints WHERE id = $1 AND user_id = $2', [
    id,
    req.user!.id,
  ]);
  if (!rows[0]) throw new HttpError(404, 'Endpoint not found');
  res.json({ endpoint: toEndpointDto(rows[0]) });
});

endpointsRouter.patch('/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const body = updateBody.parse(req.body);
  const { rows } = await pool.query<EndpointRow>(
    `UPDATE endpoints SET
       name       = COALESCE($3, name),
       target_url = COALESCE($4, target_url),
       is_active  = COALESCE($5, is_active),
       secret     = COALESCE($6, secret)
     WHERE id = $1 AND user_id = $2 RETURNING *`,
    [id, req.user!.id, body.name ?? null, body.targetUrl ?? null, body.isActive ?? null, body.rotateSecret ? newSecret() : null],
  );
  if (!rows[0]) throw new HttpError(404, 'Endpoint not found');
  res.json({ endpoint: toEndpointDto(rows[0]) });
});

endpointsRouter.delete('/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { rowCount } = await pool.query('DELETE FROM endpoints WHERE id = $1 AND user_id = $2', [id, req.user!.id]);
  if (!rowCount) throw new HttpError(404, 'Endpoint not found');
  res.status(204).end();
});
