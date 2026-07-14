const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal server error';
  const code = err.code || 'INTERNAL_ERROR';
  const isOperational = err instanceof ApiError || err.isOperational;

  if (!isOperational || statusCode >= 500) {
    if (isOperational) {
      logger.warn('Operational error', {
        requestId: req.requestId,
        message: err.message,
        code,
        path: req.originalUrl,
        method: req.method,
        userId: req.userId || null,
      });
    } else {
      logger.error('Unhandled error', {
        requestId: req.requestId,
        message: err.message,
        stack: err.stack,
        path: req.originalUrl,
        method: req.method,
        userId: req.userId || null,
      });
    }
  } else {
    logger.warn('Request error', {
      requestId: req.requestId,
      message: err.message,
      code,
      path: req.originalUrl,
      method: req.method,
      userId: req.userId || null,
    });
  }

  return res.status(statusCode).json({
    success: false,
    data: null,
    error: {
      message:
        statusCode === 500 && !(err instanceof ApiError) ? 'Internal server error' : message,
      code,
      details: err.details || null,
      requestId: req.requestId || null,
    },
  });
}

module.exports = errorHandler;
