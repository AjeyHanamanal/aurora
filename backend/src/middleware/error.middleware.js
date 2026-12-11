import { AppError } from '../utils/errors.js';

/**
 * Client responses never include stack traces or credentials.
 * @param {{ nodeEnv: string, logger?: { error: (message: string, details?: Record<string, unknown>) => void } }} options
 */
export function createErrorMiddleware(options) {
  const logger = options.logger;

  return function errorMiddleware(error, req, res, next) {
    if (res.headersSent) return next(error);
    const appError = error instanceof AppError ? error : null;
    const parseError = error?.type === 'entity.parse.failed';
    const tooLarge = error?.type === 'entity.too.large';
    const statusCode = appError?.statusCode ?? (parseError ? 400 : tooLarge ? 413 : 500);
    const code = appError?.code ?? (parseError ? 'INVALID_JSON' : tooLarge ? 'PAYLOAD_TOO_LARGE' : 'INTERNAL');
    const message = appError?.expose === true ? appError.message :
      parseError ? 'Request body must contain valid JSON.' :
      tooLarge ? 'Request body is too large.' : 'Internal server error.';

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
