require('express-async-errors');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const mongoose = require('mongoose');
const config = require('./config');
const requestId = require('./middleware/requestId');
const requestLogger = require('./middleware/requestLogger');
const { globalLimiter } = require('./middleware/rateLimiter');
const errorHandler = require('./middleware/errorHandler');
const { isFirebaseConfigured } = require('./config/firebase');
const { getRedis } = require('./config/redis');
const { getRedisAdapterStatus } = require('./sockets/adapter/redisAdapter');
const routes = require('./routes');

const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(
  cors({
    origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(','),
    credentials: true,
  }),
);
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(requestId);
app.use(requestLogger);
app.use(globalLimiter);

async function resolveRedisStatus() {
  try {
    const client = getRedis();
    if (client.status === 'wait') {
      await client.connect();
    }
    if (client.status !== 'ready') return 'down';
    await client.ping();
    return 'up';
  } catch {
    return 'down';
  }
}

app.get('/health', async (_req, res) => {
  const mongoReady = mongoose.connection.readyState === 1;
  const redis = await resolveRedisStatus();
  const socketAdapter = getRedisAdapterStatus();

  res.json({
    success: true,
    data: {
      status: mongoReady ? 'ok' : 'degraded',
      service: 'novachat-server',
      env: config.env,
      mongo: mongoReady ? 'up' : 'down',
      redis,
      socketAdapter: socketAdapter.enabled ? 'redis' : 'memory',
      socketAdapterReason: socketAdapter.enabled ? null : socketAdapter.reason,
      firebase: isFirebaseConfigured() ? 'configured' : 'not_configured',
      jwtPlaceholders: Boolean(config.jwt?.usingPlaceholders),
      e2e: Boolean(config.e2e?.enabled),
      uptimeSec: Math.floor(process.uptime()),
    },
    error: null,
  });
});

app.use('/v1', routes);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    data: null,
    error: { message: 'Route not found', code: 'NOT_FOUND' },
  });
});

app.use(errorHandler);

module.exports = app;
