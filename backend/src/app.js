import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';

import { createErrorMiddleware } from './middleware/error.middleware.js';
import { createChannelRouter } from './routes/channel.routes.js';
import { createHealthRouter } from './routes/health.routes.js';

/**
 * @param {{
 *   env: { nodeEnv: string, youtubeConfigured: boolean },
 *   catalog: { getChannels: () => Promise<unknown> },
 *   liveStatusService?: { getAll: Function, registerChannelId: Function } | null,
 *   rateLimitEnabled?: boolean,
 *   logger?: { error: (message: string, details?: Record<string, unknown>) => void }
 * }} options
 */
export function createApp(options) {
  const app = express();
  const rateLimitEnabled = options.rateLimitEnabled !== false;

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors(createCorsOptions(options.env.nodeEnv, options.env.webOrigins ?? [])));
  app.use(express.json({ limit: '32kb' }));

  if (rateLimitEnabled) {
    app.use(
      '/api',
      rateLimit({
        windowMs: 60_000,
        limit: 60,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
          ok: false,
          error: {
            code: 'RATE_LIMIT',
            message: 'Too many requests.',
            retryable: true,
          },
        },
      }),
    );
  }

  app.use('/api/health', createHealthRouter(options.env));
  app.use('/api/channels', createChannelRouter(options.catalog, options.liveStatusService ?? null, options.recent, options.channels));

  app.use((req, res) => {
    res.status(404).json({
      ok: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found.',
        retryable: false,
      },
    });
  });

  app.use(createErrorMiddleware({ nodeEnv: options.env.nodeEnv, logger: options.logger }));

  return app;
}

/**
 * Development and test reflect the request origin so Expo web can call locally.
 * Production does not allow browser cross-origin access until an explicit origin list exists.
 * Native clients do not rely on CORS.
 * @param {string} nodeEnv
 */
function createCorsOptions(nodeEnv, webOrigins) {
  if (nodeEnv === 'production') {
    return { origin: webOrigins };
  }

  return { origin: true };
}
