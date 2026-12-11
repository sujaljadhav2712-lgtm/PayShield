import { AppError } from '../utils/errors.js';
import { sendError } from '../utils/apiResponse.js';
import { logger } from '../config/logger.js';
import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  return sendError(res, {
    statusCode: 404,
    code: 'ROUTE_NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`
  });
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return sendError(res, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details
    });
  }

  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({
      path: e.path,
      message: e.message
    }));
    return sendError(res, {
      statusCode: 422,
      code: 'VALIDATION_ERROR',
      message: 'Database validation failed',
      details
    });
  }

  if (err?.name === 'CastError') {
    return sendError(res, {
      statusCode: 400,
      code: 'INVALID_IDENTIFIER',
      message: `Invalid ${err.path}: ${err.value}`
    });
  }

  if (err?.code === 11000) {
    const fields = Object.keys(err.keyPattern || {});
    return sendError(res, {
      statusCode: 409,
      code: 'DUPLICATE_RESOURCE',
      message: `Duplicate value for ${fields.join(', ') || 'unique field'}`
    });
  }

  logger.error('Unhandled server error', {
    requestId: req.requestId,
    error: err?.message,
    stack: env.isProd ? undefined : err?.stack
  });

  return sendError(res, {
    statusCode: 500,
    code: 'INTERNAL_SERVER_ERROR',
    message: env.isProd ? 'An unexpected error occurred' : err?.message || 'Internal server error'
  });
}
