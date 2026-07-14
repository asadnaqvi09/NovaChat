const { Queue } = require('bullmq');
const IORedis = require('ioredis');
const config = require('../config');
const logger = require('../utils/logger');

const QUEUE_NAMES = {
  STATUS_EXPIRY: 'statusExpiry',
  PUSH_DISPATCH: 'pushDispatch',
  MEDIA_CLEANUP: 'mediaCleanup',
};

let connection = null;
let bullUnavailable = false;
const queues = {
  statusExpiry: null,
  pushDispatch: null,
  mediaCleanup: null,
};

function getBullConnection() {
  if (connection) return connection;
  connection = new IORedis(config.redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: true,
    retryStrategy: () => null,
  });
  connection.on('error', (err) => {
    logger.debug('BullMQ Redis error', { message: err.message });
  });
  return connection;
}

async function ensureQueues() {
  if (bullUnavailable) return queues;
  if (queues.statusExpiry) return queues;

  try {
    const conn = getBullConnection();
    if (conn.status !== 'ready') {
      await conn.connect();
    }

    queues.statusExpiry = new Queue(QUEUE_NAMES.STATUS_EXPIRY, { connection: conn });
    queues.pushDispatch = new Queue(QUEUE_NAMES.PUSH_DISPATCH, { connection: conn });
    queues.mediaCleanup = new Queue(QUEUE_NAMES.MEDIA_CLEANUP, { connection: conn });

    logger.info('BullMQ queues ready');
    return queues;
  } catch (error) {
    bullUnavailable = true;
    logger.warn('BullMQ queues unavailable', { message: error.message });
    try {
      if (connection) {
        connection.disconnect();
        connection = null;
      }
    } catch {
      /* ignore */
    }
    queues.statusExpiry = null;
    queues.pushDispatch = null;
    queues.mediaCleanup = null;
    return queues;
  }
}

async function scheduleStatusExpiry(statusId, expiresAt) {
  try {
    const q = await ensureQueues();
    if (!q.statusExpiry) return false;

    const delay = Math.max(0, new Date(expiresAt).getTime() - Date.now());
    await q.statusExpiry.add(
      'expire-status',
      { statusId: String(statusId) },
      {
        delay,
        jobId: `status-expire-${statusId}`,
        removeOnComplete: true,
        removeOnFail: 50,
      },
    );
    return true;
  } catch (error) {
    logger.warn('scheduleStatusExpiry failed', {
      message: error.message,
      statusId,
    });
    return false;
  }
}

async function enqueuePushJob(payload) {
  try {
    const q = await ensureQueues();
    if (!q.pushDispatch) return false;
    await q.pushDispatch.add('dispatch-push', payload, {
      removeOnComplete: 100,
      removeOnFail: 50,
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
    });
    return true;
  } catch (error) {
    logger.warn('enqueuePushJob failed', { message: error.message });
    return false;
  }
}

module.exports = {
  QUEUE_NAMES,
  queues,
  ensureQueues,
  scheduleStatusExpiry,
  enqueuePushJob,
  getBullConnection,
};
