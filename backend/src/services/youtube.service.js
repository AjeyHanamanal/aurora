import { AppError } from '../utils/errors.js';
import { sanitize } from '../utils/logger.js';

export const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';
const ID_BATCH_SIZE = 50;
const QUOTA_REASONS = new Set(['quotaExceeded', 'dailyLimitExceeded', 'rateLimitExceeded', 'userRateLimitExceeded']);

/**
 * Official YouTube Data API v3 client. Callers inject `fetch` in tests.
 * The scheduler owns live and archived search budgeting.
 *
 * @param {{
 *   apiKey: string,
 *   timeoutMs: number,
 *   tryConsumeData?: () => boolean,
 *   fetchImpl?: typeof fetch,
 *   logger: { error: (message: string, details?: Record<string, unknown>) => void }
 * }} options
 */
export function createYouTubeService(options) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const { apiKey, timeoutMs, logger } = options;

  /**
   * @param {string} resource
   * @param {Record<string, string>} params
   */
  async function request(resource, params) {
    if (!apiKey) {
      throw new AppError('CONFIGURATION', 'YouTube API key is not configured.', {
        statusCode: 503,
        retryable: false,
      });
    }

    if (resource !== 'search' && options.tryConsumeData && !options.tryConsumeData()) {
      throw new AppError('QUOTA', 'Daily YouTube data budget is exhausted.', { statusCode: 503 });
    }
    const url = new URL(`${YOUTUBE_API_BASE}/${resource}`);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
    url.searchParams.set('key', apiKey);

    let response;
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      if (name === 'TimeoutError' || name === 'AbortError') {
        logger.error('YouTube request timed out', { resource });
        throw new AppError('TIMEOUT', 'YouTube request timed out.', {
          statusCode: 504,
          retryable: true,
        });
      }

      const rawMessage = error instanceof Error ? error.message : 'network failure';
      logger.error('YouTube network error', { resource, message: String(sanitize(rawMessage)) });
      throw new AppError('NETWORK', 'Unable to reach YouTube.', {
        statusCode: 502,
        retryable: true,
      });
    }

    const body = await readJson(response);

    if (!response.ok) {
      const reason = readErrorReason(body);
      logger.error('YouTube request failed', {
        resource,
        status: response.status,
        reason,
      });

      if (response.status === 429 || QUOTA_REASONS.has(reason)) {
        throw new AppError('QUOTA', 'YouTube API quota is exhausted.', {
          statusCode: 503,
          retryable: true,
        });
      }

      throw new AppError('YOUTUBE_HTTP', 'YouTube request failed.', {
        statusCode: 502,
        retryable: response.status >= 500,
      });
    }

    if (!Array.isArray(body?.items) || body.items.some((item) =>
      item === null || typeof item !== 'object' || Array.isArray(item) ||
      (resource === 'search' && typeof item.id?.videoId !== 'string') ||
      ((resource === 'videos' || resource === 'channels') && typeof item.id !== 'string')
    )) {
      throw new AppError('INVALID_UPSTREAM', 'YouTube returned an invalid response.', {
        statusCode: 502,
        retryable: true,
      });
    }
    return body;
  }

  /**
   * Resolve a canonical channel id with channels.list `forHandle`.
   * Does not invent an id when YouTube returns no item.
   * @param {string} handle
   */
  async function lookupChannelByHandle(handle) {
    const forHandle = handle.replace(/^@/, '');
    const body = await request('channels', {
      part: 'id',
      forHandle,
    });

    const id = body?.items?.[0]?.id;
    if (typeof id !== 'string' || id.trim() === '') {
      throw new AppError('INVALID_CHANNEL', `No YouTube channel found for handle ${handle}.`, {
        statusCode: 422,
        retryable: false,
      });
    }

    return { youtubeChannelId: id };
  }

  /**
   * Batch snippet lookups. channels.list accepts up to 50 ids per call.
   * @param {readonly string[]} ids
   */
  async function getChannelsByIds(ids) {
    const unique = [...new Set(ids.filter((id) => typeof id === 'string' && id.length > 0))];
    /** @type {ReturnType<typeof mapChannel>[]} */
    const channels = [];

    for (let index = 0; index < unique.length; index += ID_BATCH_SIZE) {
      const batch = unique.slice(index, index + ID_BATCH_SIZE);
      const body = await request('channels', {
        part: 'id,snippet,statistics,contentDetails',
        id: batch.join(','),
      });

      for (const item of body?.items ?? []) {
        const mapped = mapChannel(item);
        if (mapped) {
          channels.push(mapped);
        }
      }
    }

    return channels;
  }

  /**
   * Discover active public live broadcasts on a channel using search.list.
   *
   * Search has a separate daily budget. Only call this from the background
   * scheduler — never trigger it inline from an incoming HTTP request.
   *
   * Returns up to `maxResults` candidate video IDs. Callers MUST verify
   * these IDs with getVideoDetails() before marking a channel live.
   *
   * @param {string} channelId  Canonical UC… channel ID.
   * @param {number} [maxResults]  Bounded between 1 and 5.
   */
  async function searchLiveVideos(channelId, maxResults = 3) {
    const bounded = Math.max(1, Math.min(5, maxResults));
    const body = await request('search', {
      part: 'snippet',
      channelId,
      eventType: 'live',
      type: 'video',
      maxResults: String(bounded),
    });

    /** @type {string[]} */
    const videoIds = [];
    for (const item of body?.items ?? []) {
      const id = item?.id?.videoId;
      if (typeof id === 'string' && id.length > 0) {
        videoIds.push(id);
      }
    }
    return videoIds;
  }

  /**
   * Fetch full broadcast details for one or more video IDs using videos.list.
   *
   * Requests snippet, liveStreamingDetails, and status parts.
   * Quota cost: 1 unit per call regardless of number of ids (up to 50 per
   * batch; multiple batches may be issued for larger sets).
   *
   * Returns verified live broadcasts only — items whose liveStreamingDetails
   * exists and whose liveStreamingDetails.activeLiveChatId (or
   * actualEndTime absence) confirms they are still active.
   *
   * @param {readonly string[]} videoIds
   */
  async function getVideoDetails(videoIds) {
    const unique = [...new Set(videoIds.filter((id) => typeof id === 'string' && id.length > 0))];
    /** @type {ReturnType<typeof mapVideo>[]} */
    const results = [];

    for (let index = 0; index < unique.length; index += ID_BATCH_SIZE) {
      const batch = unique.slice(index, index + ID_BATCH_SIZE);
      const body = await request('videos', {
        part: 'id,snippet,liveStreamingDetails,status',
        id: batch.join(','),
      });

      for (const item of body?.items ?? []) {
        const mapped = mapVideo(item);
        if (mapped) {
          results.push(mapped);
        }
      }
    }

    return results;
  }

  async function getUploadIds(playlistId) {
    const body = await request('playlistItems', {
      part: 'contentDetails', playlistId, maxResults: '50',
    });
    return (body?.items ?? []).map((item) => item.contentDetails?.videoId);
  }

  async function searchCompletedVideos(channelId) {
    const body = await request('search', {
      part: 'id', channelId, eventType: 'completed', type: 'video',
      order: 'date', maxResults: '10',
    });
    return (body?.items ?? []).map((item) => item.id?.videoId);
  }

  async function fetchVideoItems(videoIds) {
    const ids = [...new Set(videoIds.filter((id) => typeof id === 'string' && /^[\w-]{11}$/.test(id)))].slice(0, 50);
    if (!ids.length) return [];
    const body = await request('videos', {
      part: 'snippet,status,contentDetails,liveStreamingDetails', id: ids.join(','),
    });
    return (body?.items ?? []).filter((video) => ids.includes(video.id));
  }

  function mapRecordedVideos(items, channelId) {
    const videos = new Map();
    for (const video of items) {
      const { snippet, status, contentDetails, liveStreamingDetails } = video;
      if (snippet?.channelId !== channelId || !snippet.title ||
          status?.privacyStatus !== 'public' || status.embeddable !== true ||
          (status.uploadStatus && status.uploadStatus !== 'processed') ||
          ['live', 'upcoming'].includes(snippet.liveBroadcastContent) ||
          (liveStreamingDetails && !liveStreamingDetails.actualEndTime)) continue;
      const publishedAt = liveStreamingDetails?.actualEndTime ?? snippet.publishedAt;
      if (typeof publishedAt !== 'string' || !Number.isFinite(Date.parse(publishedAt))) continue;
      videos.set(video.id, {
        videoId: video.id,
        title: snippet.title,
        thumbnailUrl: thumbnail(snippet),
        publishedAt,
        duration: contentDetails?.duration ?? null,
        embeddable: true,
        kind: liveStreamingDetails ? 'completed' : 'upload',
      });
    }
    return [...videos.values()].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 10);
  }

  async function getRecordedVideos(ids, channelId) {
    return mapRecordedVideos(await fetchVideoItems(ids), channelId);
  }

  async function getUploadsSnapshot(playlistId, channelId) {
    const items = await fetchVideoItems(await getUploadIds(playlistId));
    return {
      videos: mapRecordedVideos(items, channelId),
      liveCandidateIds: items
        .filter((item) => item.snippet?.channelId === channelId && item.status?.privacyStatus === 'public')
        .map(mapVideo).filter(Boolean).map((video) => video.videoId),
    };
  }

  return { lookupChannelByHandle, getChannelsByIds, searchLiveVideos, getVideoDetails,
    getUploadsSnapshot, getRecordedVideos, searchCompletedVideos };
}

/**
 * Map a raw videos.list item to a structured broadcast record.
 * Returns null for items that are not currently live (actualEndTime set,
 * or liveStreamingDetails missing).
 * @param {unknown} item
 */
function mapVideo(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }

  const record = /** @type {Record<string, any>} */ (item);
  if (typeof record.id !== 'string' || record.id.length === 0) {
    return null;
  }

  const lsd = record.liveStreamingDetails;
  if (!lsd || typeof lsd !== 'object') {
    return null;
  }

  if (
    !lsd.actualStartTime ||
    lsd.actualEndTime ||
    (record.snippet?.liveBroadcastContent && record.snippet.liveBroadcastContent !== 'live')
  ) {
    // Upcoming, ended, and archived streams do not count as live.
    return null;
  }

  const thumbnails = record.snippet?.thumbnails ?? {};
  const thumbnailUrl =
    thumbnails.maxres?.url ||
    thumbnails.high?.url ||
    thumbnails.medium?.url ||
    thumbnails.default?.url ||
    null;

  const rawViewers = lsd.concurrentViewers;
  const concurrentViewers =
    typeof rawViewers === 'string' && /^\d+$/.test(rawViewers)
      ? Number(rawViewers)
      : typeof rawViewers === 'number' && Number.isFinite(rawViewers)
        ? rawViewers
        : null;

  const embeddable = record.status?.embeddable === true;

  return {
    videoId: record.id,
    youtubeChannelId: record.snippet?.channelId ?? null,
    title: typeof record.snippet?.title === 'string' ? record.snippet.title : null,
    description:
      typeof record.snippet?.description === 'string' ? record.snippet.description : null,
    thumbnailUrl: typeof thumbnailUrl === 'string' ? thumbnailUrl : null,
    concurrentViewers,
    actualStartTime:
      typeof lsd.actualStartTime === 'string' && lsd.actualStartTime.length > 0
        ? lsd.actualStartTime
        : null,
    actualEndTime: null, // already filtered above
    embeddable,
  };
}

/**
 * @param {unknown} item
 */
function mapChannel(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }

  const record = /** @type {Record<string, any>} */ (item);
  if (typeof record.id !== 'string' || record.id.length === 0) {
    return null;
  }

  const thumbnails = record.snippet?.thumbnails ?? {};
  const thumbnailUrl =
    thumbnails.high?.url || thumbnails.medium?.url || thumbnails.default?.url || null;

  return {
    youtubeChannelId: record.id,
    subscriberCount: record.statistics?.hiddenSubscriberCount === false
      ? optionalCount(record.statistics.subscriberCount) : null,
    hiddenSubscriberCount: record.statistics?.hiddenSubscriberCount ?? null,
    uploadsPlaylistId: record.contentDetails?.relatedPlaylists?.uploads ?? null,
    name: typeof record.snippet?.title === 'string' ? record.snippet.title : null,
    description: typeof record.snippet?.description === 'string' ? record.snippet.description : null,
    thumbnailUrl: typeof thumbnailUrl === 'string' ? thumbnailUrl : null,
  };
}

function thumbnail(snippet) {
  const images = snippet?.thumbnails;
  return images?.maxres?.url ?? images?.standard?.url ?? images?.high?.url ?? images?.medium?.url ?? images?.default?.url ?? null;
}

function optionalCount(value) {
  return typeof value === 'string' && /^\d+$/.test(value) && Number.isSafeInteger(Number(value))
    ? Number(value) : null;
}

/**
 * @param {Response} response
 */
async function readJson(response) {
  try {
    return await response.json();
  } catch (error) {
    if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')) {
      throw new AppError('TIMEOUT', 'YouTube request timed out.', { statusCode: 504, retryable: true });
    }
    return null;
  }
}

/**
 * @param {any} body
 */
function readErrorReason(body) {
  const reason = body?.error?.errors?.[0]?.reason;
  return typeof reason === 'string' ? reason : '';
}
