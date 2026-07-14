const { Worker } = require('bullmq');
const logger = require('../../utils/logger');
const StatusUpdate = require('../../models/StatusUpdate');
const statusService = require('../../modules/status/status.service');
const { QUEUE_NAMES, getBullConnection } = require('../queues');

async function expireStatusById(statusId) {
  const status = await StatusUpdate.findById(statusId);
  if (!status || status.deletedAt) return false;
  if (status.expiresAt > new Date()) return false;
  status.deletedAt = new Date();
  await status.save();
  logger.info('Status expired by job', { statusId: String(statusId) });
  return true;
}

function createStatusExpiryWorker() {
  const connection = getBullConnection();
  const worker = new Worker(
    QUEUE_NAMES.STATUS_EXPIRY,
    async (job) => {
      if (job.name === 'expire-status' && job.data?.statusId) {
        await expireStatusById(job.data.statusId);
        return;
      }
      if (job.name === 'sweep-expired') {
        const count = await statusService.expireDueStatuses();
        logger.info('Status expiry sweep complete', { expiredCount: count });
      }
    },
    { connection },
  );

  worker.on('failed', (job, err) => {
    logger.error('statusExpiry worker failed', {
      jobId: job?.id,
      message: err.message,
    });
  });

  return worker;
}

module.exports = {
  createStatusExpiryWorker,
  expireStatusById,
};
