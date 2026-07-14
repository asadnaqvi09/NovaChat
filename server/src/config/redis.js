const Redis = require('ioredis');
const logger = require('../utils/logger');
const config = require('./index');

let redisClient = null;

function getRedis() {
  if (redisClient) return redisClient;

  redisClient = new Redis(config.redisUrl, {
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

  redisClient.on('connect', () => logger.info('Redis connecting…'));
  redisClient.on('ready', () => logger.info('Redis ready'));
  redisClient.on('end', () => logger.warn('Redis connection closed'));
  redisClient.on('error', (err) => {
    if (err.message?.includes('ECONNREFUSED')) {
      logger.debug('Redis connection refused', { message: err.message });
      return;
    }
    logger.error('Redis error', { message: err.message });
  });

  return redisClient;
}

async function connectRedis() {
  const client = getRedis();
  if (client.status === 'wait') {
    await client.connect();
  }
  await client.ping();
  return client;
}

module.exports = { getRedis, connectRedis };
