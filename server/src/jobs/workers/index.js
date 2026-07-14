const logger = require('../../utils/logger');
const { ensureQueues, QUEUE_NAMES } = require('../queues');
const { createStatusExpiryWorker } = require('./statusExpiry.worker');
const { createPushDispatchWorker } = require('./pushDispatch.worker');
const { createMediaCleanupWorker } = require('./mediaCleanup.worker');

let statusExpiryWorker = null;
let pushDispatchWorker = null;
let mediaCleanupWorker = null;
let sweepTimer = null;

async function startWorkers() {
  try {
    const queues = await ensureQueues();
    if (!queues.statusExpiry) {
      logger.info('Job workers skipped — Redis/BullMQ unavailable');
      sweepTimer = setInterval(() => {
        const statusService = require('../../modules/status/status.service');
        statusService
          .expireDueStatuses()
          .catch((error) => {
            logger.warn('Inline status expiry sweep failed', { message: error.message });
          });
      }, 5 * 60 * 1000);
      if (typeof sweepTimer.unref === 'function') sweepTimer.unref();
      return;
    }

    statusExpiryWorker = createStatusExpiryWorker();
    pushDispatchWorker = createPushDispatchWorker();
    mediaCleanupWorker = createMediaCleanupWorker();

    await queues.statusExpiry.add(
      'sweep-expired',
      {},
      {
        repeat: { every: 5 * 60 * 1000 },
        jobId: 'status-expiry-sweep',
        removeOnComplete: true,
      },
    );

    if (queues.mediaCleanup) {
      await queues.mediaCleanup.add(
        'sweep-orphans',
        {},
        {
          repeat: { every: 60 * 60 * 1000 },
          jobId: 'media-cleanup-sweep',
          removeOnComplete: true,
        },
      );
    }

    logger.info('BullMQ workers started', {
      queues: [
        QUEUE_NAMES.STATUS_EXPIRY,
        QUEUE_NAMES.PUSH_DISPATCH,
        QUEUE_NAMES.MEDIA_CLEANUP,
      ],
    });
  } catch (error) {
    logger.warn('Job workers not started', { message: error.message });
  }
}

module.exports = {
  startWorkers,
  statusExpiryWorker,
  pushDispatchWorker,
  mediaCleanupWorker,
};
