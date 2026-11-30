import type {
  ErrorRequestHandler,
  NextFunction,
  Request,
  RequestHandler,
  Response,
} from 'express';
import type { ApiError } from '../../shared/types.js';
import { formatError, logger } from './logger.js';

/** An error with an HTTP status and a message that is safe to show to a user. */
export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

/** Sends anything a handler throws or rejects with to the error middleware. */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void,
): RequestHandler {
  return (req, res, next) => {
    try {
      Promise.resolve(fn(req, res, next)).catch(next);
    } catch (err) {
      next(err);
    }
  };
}

function sendError(res: Response, status: number, message: string): void {
  const body: ApiError = { error: message };
  res.status(status).json(body);
}

export const apiNotFoundHandler: RequestHandler = (_req, res) => {
  sendError(res, 404, 'API endpoint not found.');
};

export const apiErrorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const path = req?.originalUrl || req?.url;

  if (err instanceof HttpError) {
    const level = err.status >= 500 ? 'error' : 'warn';
    logger[level]('http', err.message, { status: err.status, path });
    sendError(res, err.status, err.message);
    return;
  }

  const bodyParserStatus =
    typeof err === 'object' && err !== null ? (err as { status?: number }).status : undefined;

  if (bodyParserStatus === 413) {
    logger.warn('http', 'Request payload too large', { status: 413, path });
    sendError(res, 413, 'Request payload is too large.');
    return;
  }

  if (err instanceof SyntaxError && bodyParserStatus !== undefined) {
    logger.warn('http', 'Invalid JSON request body', { status: 400, path });
    sendError(res, 400, 'Invalid JSON request body.');
    return;
  }

  // Unknown failures are logged in full but never echoed back, because the
  // client shows the error text to the user.
  logger.error('http', 'Unhandled API error', { error: formatError(err), path });
  sendError(res, 500, 'Something went wrong on the server. Please try again.');
};
