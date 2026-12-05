import { Router } from 'express';

import { createChannelController } from '../controllers/channel.controller.js';

/**
 * @param {{ getChannels: () => Promise<unknown> }} catalog
 * @param {{ getAll: Function, registerChannelId: Function } | null} [liveStatusService]
 */
export function createChannelRouter(catalog, liveStatusService = null) {
  const router = Router();
  router.get('/', createChannelController(catalog, liveStatusService));
  return router;
}
