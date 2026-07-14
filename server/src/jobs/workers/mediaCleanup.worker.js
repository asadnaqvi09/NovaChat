const { Worker } = require('bullmq');
const logger = require('../../utils/logger');
const MediaAttachment = require('../../models/MediaAttachment');
const { QUEUE_NAMES, getBullConnection } = require('../queues');

async function cleanupOrphanMedia() {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const result = await MediaAttachment.deleteMany({
    messageId: null,
    createdAt: { $lt: cutoff },
    status: { $in: ['pending', 'uploaded', 'failed'] },
  }).catch(() => ({ deletedCount: 0 }));

  logger.info('mediaCleanup sweep', { deletedCount: result.deletedCount || 0 });
  return result.deletedCount || 0;
}

function createMediaCleanupWorker() {
  const connection = getBullConnection();
  const worker = new Worker(
    QUEUE_NAMES.MEDIA_CLEANUP,
    async (job) => {
      if (job.name === 'sweep-orphans' || job.name === 'cleanup') {
        return cleanupOrphanMedia();
      }
      return null;
    },
    { connection },
  );

  worker.on('failed', (job, err) => {
    logger.error('mediaCleanup worker failed', {
      jobId: job?.id,
      message: err.message,
    });
  });

  return worker;
}

module.exports = {
  createMediaCleanupWorker,
  cleanupOrphanMedia,
};
