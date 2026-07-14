const { Worker } = require('bullmq');
const logger = require('../../utils/logger');
const notificationsService = require('../../modules/notifications/notifications.service');
const { QUEUE_NAMES, getBullConnection } = require('../queues');

function createPushDispatchWorker() {
  const connection = getBullConnection();
  const worker = new Worker(
    QUEUE_NAMES.PUSH_DISPATCH,
    async (job) => {
      if (job.name === 'dispatch-push') {
        const result = await notificationsService.dispatchPushPayload(job.data || {});
        logger.info('pushDispatch job done', {
          jobId: job.id,
          sent: result.sent,
          skipped: result.skipped,
        });
        return result;
      }
      logger.warn('Unknown pushDispatch job', { name: job.name, jobId: job.id });
      return null;
    },
    { connection },
  );

  worker.on('failed', (job, err) => {
    logger.error('pushDispatch worker failed', {
      jobId: job?.id,
      message: err.message,
    });
  });

  return worker;
}

module.exports = {
  createPushDispatchWorker,
};
