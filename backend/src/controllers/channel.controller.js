/**
 * Channel controller — merges catalog metadata with live status entries.
 *
 * The catalog owns: id, youtubeChannelId, youtubeHandle, name, thumbnailUrl,
 *                   description, updatedAt (metadata).
 * The live-status service owns: status, liveVideoId, liveTitle,
 *   liveDescription, liveThumbnailUrl, concurrentViewers, actualStartTime,
 *   embeddable, lastDiscoveryAt, lastStatusCheckAt, isStale.
 *
 * When no live status entry exists for a channel yet, all live fields are
 * null and status is "unknown" — never fabricated.
 *
 * @param {{
 *   getChannels: () => Promise<{ channels: unknown[], cache: unknown }>
 * }} catalog
 * @param {{
 *   getAll: (channelIdMap: ReadonlyMap<string, string>) => LiveStatusEntry[],
 *   registerChannelId: (channelId: string, youtubeChannelId: string) => void
 * } | null} [liveStatusService]
 */
export function createChannelController(catalog, liveStatusService = null) {
  return async function listChannels(_req, res, next) {
    try {
      const { channels: metaChannels, cache } = /** @type {any} */ (
        await catalog.getChannels()
      );

      // After every catalog refresh, register any newly resolved UC… ids so
      // the scheduler can run search.list for those channels.
      if (liveStatusService) {
        for (const ch of metaChannels) {
          if (typeof ch.youtubeChannelId === 'string' && ch.youtubeChannelId.length > 0) {
            liveStatusService.registerChannelId(ch.id, ch.youtubeChannelId);
          }
        }
      }

      // Build a map of internal id → canonical YouTube channel id for the
      // live-status service to consume.
      /** @type {Map<string, string>} */
      const channelIdMap = new Map();
      for (const ch of metaChannels) {
        if (typeof ch.youtubeChannelId === 'string') {
          channelIdMap.set(ch.id, ch.youtubeChannelId);
        }
      }

      // Pull live status (safe if the service is absent).
      const liveEntries = liveStatusService
        ? liveStatusService.getAll(channelIdMap)
        : [];
      const liveMap = new Map(liveEntries.map((e) => [e.id, e]));

      // Merge metadata + live status into the final per-channel record.
      const channels = metaChannels.map((meta) => {
        const live = liveMap.get(meta.id);
        return {
          // ── Metadata fields (from catalog / YouTube snippet) ───────────────
          id: meta.id,
          youtubeChannelId: meta.youtubeChannelId ?? null,
          youtubeHandle: meta.youtubeHandle,
          name: meta.name ?? null,
          thumbnailUrl: meta.thumbnailUrl ?? null,
          description: meta.description ?? null,
          ...(meta.resolutionError ? { resolutionError: meta.resolutionError } : {}),
          // ── Live status fields ─────────────────────────────────────────────
          status: live?.status ?? 'unknown',
          liveVideoId: live?.liveVideoId ?? null,
          liveTitle: live?.liveTitle ?? null,
          liveDescription: live?.liveDescription ?? null,
          liveThumbnailUrl: live?.liveThumbnailUrl ?? null,
          concurrentViewers: live?.concurrentViewers ?? null,
          actualStartTime: live?.actualStartTime ?? null,
          embeddable: live?.embeddable ?? null,
          lastDiscoveryAt: live?.lastDiscoveryAt ?? null,
          lastStatusCheckAt: live?.lastStatusCheckAt ?? null,
          updatedAt: live?.updatedAt ?? meta.updatedAt ?? null,
          isStale: live?.isStale ?? true,
        };
      });

      res.status(200).json({ ok: true, data: { channels, cache } });
    } catch (error) {
      next(error);
    }
  };
}

/**
 * @typedef {{
 *   id: string,
 *   status: 'live' | 'offline' | 'unknown',
 *   liveVideoId: string | null,
 *   liveTitle: string | null,
 *   liveDescription: string | null,
 *   liveThumbnailUrl: string | null,
 *   concurrentViewers: number | null,
 *   actualStartTime: string | null,
 *   embeddable: boolean | null,
 *   lastDiscoveryAt: string | null,
 *   lastStatusCheckAt: string | null,
 *   updatedAt: string | null,
 *   isStale: boolean
 * }} LiveStatusEntry
 */
