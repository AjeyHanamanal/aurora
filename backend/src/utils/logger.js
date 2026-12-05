const SECRET_KEY_PATTERN = /([?&#]key=)[^&\s'"]+/gi;
const SENSITIVE_FIELDS = new Set(['key', 'apikey', 'api_key', 'youtubeapikey', 'authorization', 'url', 'href']);

/**
 * Strip API keys and query strings that may carry credentials.
 * @param {unknown} value
 * @returns {unknown}
 */
export function sanitize(value) {
  if (typeof value === 'string') {
    return value.replace(SECRET_KEY_PATTERN, '$1[redacted]');
  }

  if (Array.isArray(value)) {
    return value.map((entry) => sanitize(entry));
  }

  if (value && typeof value === 'object') {
    /** @type {Record<string, unknown>} */
    const cleaned = {};
    for (const [key, entry] of Object.entries(value)) {
      if (SENSITIVE_FIELDS.has(key.toLowerCase())) {
        continue;
      }
      cleaned[key] = sanitize(entry);
    }
    return cleaned;
  }

  return value;
}

/**
 * @param {{ silent?: boolean }} [options]
 */
export function createLogger(options = {}) {
  const silent = options.silent === true;

  /**
   * @param {'info' | 'error'} level
   * @param {string} message
   * @param {Record<string, unknown>} [details]
   */
  function write(level, message, details) {
    if (silent) {
      return;
    }

    const payload = {
      time: new Date().toISOString(),
      level,
      message: sanitize(message),
      ...(details ? /** @type {Record<string, unknown>} */ (sanitize(details)) : {}),
    };
    const line = JSON.stringify(payload);
    if (level === 'error') {
      console.error(line);
    } else {
      console.log(line);
    }
  }

  return {
    info(message, details) {
      write('info', message, details);
    },
    error(message, details) {
      write('error', message, details);
    },
  };
}

export const logger = createLogger();
