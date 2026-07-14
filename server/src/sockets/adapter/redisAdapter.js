const Redis = require('ioredis');
const { createAdapter } = require('@socket.io/redis-adapter');
const config = require('../../config');
const logger = require('../../utils/logger');

let pubClient = null;
let subClient = null;
let adapterStatus = {
  enabled: false,
  reason: 'not_initialized',
};

function createAdapterClient() {
  return new Redis(config.redisUrl, {
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    lazyConnect: true,
    enableOfflineQueue: false,
    connectTimeout: 1500,
    retryStrategy(times) {
      if (times > 2) return null;
      return Math.min(times * 200, 800);
    },
  });
}

async function setupRedisAdapter(io) {
  if (!io) {
    adapterStatus = { enabled: false, reason: 'missing_io' };
    return adapterStatus;
  }

  try {
    pubClient = createAdapterClient();
    subClient = pubClient.duplicate();

    pubClient.on('error', (error) => {
      logger.debug('Socket Redis pub error', { message: error.message });
    });
    subClient.on('error', (error) => {
      logger.debug('Socket Redis sub error', { message: error.message });
    });

    if (pubClient.status !== 'ready') {
      await pubClient.connect();
    }
    if (subClient.status !== 'ready') {
      await subClient.connect();
    }

    await Promise.all([pubClient.ping(), subClient.ping()]);

    io.adapter(createAdapter(pubClient, subClient));
    adapterStatus = { enabled: true, reason: null };
    logger.info('Socket.IO Redis adapter enabled');
    return adapterStatus;
  } catch (error) {
    try {
      if (pubClient) await pubClient.quit();
    } catch {}
    try {
      if (subClient) await subClient.quit();
    } catch {}
    pubClient = null;
    subClient = null;

    adapterStatus = {
      enabled: false,
      reason: error.message || 'redis_unavailable',
    };
    logger.warn('Socket.IO Redis adapter skipped — using in-memory adapter', {
      message: error.message,
    });
    return adapterStatus;
  }
}

function getRedisAdapterStatus() {
  return { ...adapterStatus };
}

module.exports = { setupRedisAdapter, getRedisAdapterStatus };
