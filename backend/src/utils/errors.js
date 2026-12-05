/**
 * Operational error safe to return to API clients.
 * `message` must never include credentials or request URLs.
 */
export class AppError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {{ statusCode?: number, retryable?: boolean }} [options]
   */
  constructor(code, message, options = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = options.statusCode ?? 500;
    this.retryable = options.retryable ?? false;
    this.expose = true;
  }
}
