import { AppError } from '../utils/errors.js';

/**
 * Client responses never include stack traces or credentials.
 * @param {{ nodeEnv: string, logger?: { error: (message: string, details?: Record<string, unknown>) => void } }} options
 */
export function createErrorMiddleware(options) {
  const logger = options.logger;

  return function errorMiddleware(error, req, res, _next) {
    const appError = error instanceof AppError ? error : null;
    const statusCode = appError?.statusCode ?? 500;
    const code = appError?.code ?? 'INTERNAL';
    const isProduction = options.nodeEnv === 'production';
    const message =
      appError?.expose === true
        ? appError.message
        : isProduction
          ? 'Internal server error.'
          : 'Internal server error.';

    logger?.error('Request failed', {
      method: req.method,
      path: req.path,
      code,
      statusCode,
    });

    res.status(statusCode).json({
      ok: false,
      error: {
        code,
        message,
        retryable: appError?.retryable ?? false,
      },
    });
  };
}
