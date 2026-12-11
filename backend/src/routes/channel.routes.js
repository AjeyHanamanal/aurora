import { Router } from 'express';
import { createChannelController } from '../controllers/channel.controller.js';

export function createChannelRouter(catalog, liveStatusService = null, recent = null, channels = []) {
  const router = Router();
  const controller = createChannelController(catalog, liveStatusService, recent, channels);
  router.get('/', controller.listChannels);
  if (recent) router.get('/:channelId/videos', controller.listVideos);
  return router;
}
