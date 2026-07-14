const logger = require('../utils/logger');

function requestLogger(req, res, next) {
  const started = Date.now();
  res.on('finish', () => {
    logger.http(`${req.method} ${req.originalUrl}`, {
      requestId: req.requestId || null,
      userId: req.userId || null,
      statusCode: res.statusCode,
      durationMs: Date.now() - started,
      ip: req.ip,
    });
  });
  next();
}

module.exports = requestLogger;
