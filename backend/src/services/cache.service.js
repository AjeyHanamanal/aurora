/**
 * Process-local metadata cache.
 * This is a single-instance development foundation. A multi-instance
 * deployment needs a shared cache so each process does not call YouTube on its own.
 */

/**
 * @param {{ now?: () => number }} [options]
 */
export function createCache(options = {}) {
  const now = options.now ?? (() => Date.now());
  /** @type {Map<string, { value: unknown, cachedAt: string, expiresAt: string, expiresAtMs: number }>} */
  const entries = new Map();
  /** @type {Map<string, Promise<unknown>>} */
  const inflight = new Map();

  /**
   * @param {string} key
   */
  function read(key) {
    const entry = entries.get(key);
    if (!entry) {
      return null;
    }

    const fresh = now() < entry.expiresAtMs;
    return {
      value: entry.value,
      fresh,
      stale: !fresh,
      cachedAt: entry.cachedAt,
      expiresAt: entry.expiresAt,
    };
  }

  /**
   * @param {string} key
   * @param {unknown} value
   * @param {number} ttlSeconds
   */
  function write(key, value, ttlSeconds) {
    const cachedAtMs = now();
    const expiresAtMs = cachedAtMs + ttlSeconds * 1000;
    const record = {
      value,
      cachedAt: new Date(cachedAtMs).toISOString(),
      expiresAt: new Date(expiresAtMs).toISOString(),
      expiresAtMs,
    };
    entries.set(key, record);
    return record;
  }

  /**
   * Share one refresh promise across concurrent callers.
   * @template T
   * @param {string} key
   * @param {() => Promise<T>} factory
   * @returns {Promise<T>}
   */
  function coalesce(key, factory) {
    const existing = inflight.get(key);
    if (existing) {
      return /** @type {Promise<T>} */ (existing);
    }

    const promise = Promise.resolve()
      .then(factory)
      .finally(() => {
        if (inflight.get(key) === promise) {
          inflight.delete(key);
        }
      });

    inflight.set(key, promise);
    return promise;
  }

  return { read, write, coalesce };
}
