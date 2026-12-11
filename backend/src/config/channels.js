import { readFileSync } from 'node:fs';

import { AppError } from '../utils/errors.js';

export const REQUIRED_CHANNEL_COUNT = 10;

const HANDLE_PATTERN = /^@[A-Za-z0-9._-]{2,}$/;
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * @param {unknown} input
 */
export function validateChannels(input) {
  if (!Array.isArray(input)) {
    throw new AppError('CONFIGURATION', 'Channel configuration must be an array.', {
      statusCode: 500,
      retryable: false,
    });
  }

  if (input.length !== REQUIRED_CHANNEL_COUNT) {
    throw new AppError(
      'CONFIGURATION',
      `Exactly ${REQUIRED_CHANNEL_COUNT} channels must be configured.`,
      { statusCode: 500, retryable: false },
    );
  }

  /** @type {Set<string>} */
  const ids = new Set();
  /** @type {Set<string>} */
  const handles = new Set();

  return input.map((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      throw new AppError('CONFIGURATION', `Channel at index ${index} is invalid.`, {
        statusCode: 500,
        retryable: false,
      });
    }

    const record = /** @type {Record<string, unknown>} */ (entry);
    const id = requireString(record.id, `channels[${index}].id`);
    const displayName = requireString(record.displayName, `channels[${index}].displayName`);
    const youtubeHandle = requireString(record.youtubeHandle, `channels[${index}].youtubeHandle`);
    const youtubeUrl = requireString(record.youtubeUrl, `channels[${index}].youtubeUrl`);

    if (!ID_PATTERN.test(id)) {
      throw new AppError('CONFIGURATION', `Channel id "${id}" is not a stable slug.`, {
        statusCode: 500,
        retryable: false,
      });
    }

    if (!HANDLE_PATTERN.test(youtubeHandle)) {
      throw new AppError('CONFIGURATION', `Channel handle "${youtubeHandle}" is invalid.`, {
        statusCode: 500,
        retryable: false,
      });
    }

    const handleKey = youtubeHandle.toLowerCase();
    if (ids.has(id) || handles.has(handleKey)) {
      throw new AppError('CONFIGURATION', 'Channel ids and handles must be unique.', {
        statusCode: 500,
        retryable: false,
      });
    }

    ids.add(id);
    handles.add(handleKey);

    const expectedYouTubeChannelId = record.expectedYouTubeChannelId;
    if (expectedYouTubeChannelId !== undefined &&
        (typeof expectedYouTubeChannelId !== 'string' || !/^UC[\w-]{22}$/.test(expectedYouTubeChannelId))) {
      throw new AppError('CONFIGURATION', 'Invalid expected YouTube channel ID.');
    }
    return { id, displayName, youtubeHandle, youtubeUrl, expectedYouTubeChannelId };
  });
}

export function loadChannelConfig() {
  const fileUrl = new URL('./channels.json', import.meta.url);
  const parsed = JSON.parse(readFileSync(fileUrl, 'utf8'));
  return validateChannels(parsed);
}

/**
 * @param {unknown} value
 * @param {string} label
 */
function requireString(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AppError('CONFIGURATION', `${label} must be a non-empty string.`, {
      statusCode: 500,
      retryable: false,
    });
  }
  return value.trim();
}
