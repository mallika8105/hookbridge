import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { errorHandler, notFound } from './lib/http.js';
import { authRouter } from './routes/auth.js';
import { endpointsRouter } from './routes/endpoints.js';
import { webhooksRouter } from './routes/webhooks.js';
import { mockTargetRouter } from './routes/mockTarget.js';
import { eventsRouter } from './routes/events.js';
import { sseRouter } from './routes/sse.js';
import { metricsRouter } from './routes/metrics.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: config.corsOrigin.split(','), credentials: false }));

  // Keep the untouched request bytes: HMAC must be computed over exactly what the
  // provider signed, not over JSON.stringify(req.body) (key order/whitespace differ).
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = Buffer.from(buf);
      },
    }),
  );

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public, non-secret settings the dashboard needs.
  app.get('/api/meta', (_req, res) => {
    res.json({ mockTargetUrl: config.mockTargetEnabled ? config.mockTargetUrl : null, publicBaseUrl: config.publicBaseUrl });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/endpoints', endpointsRouter);
  app.use('/api/events/stream', sseRouter); // before /api/events/:id
  app.use('/api/metrics', metricsRouter);
  app.use('/api/events', eventsRouter);
  app.use('/webhooks', webhooksRouter);
  if (config.mockTargetEnabled) app.use('/mock-target', mockTargetRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
