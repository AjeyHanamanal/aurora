import { Router } from 'express';

/**
 * @param {{ youtubeConfigured: boolean }} env
 */
export function createHealthRouter(env) {
  const router = Router();

  router.get('/', (_req, res) => {
    res.status(200).json({
      name: 'Aurora Stream API',
      status: 'ok',
      timestamp: new Date().toISOString(),
      youtubeConfigured: env.youtubeConfigured,
    });
  });

  return router;
}
