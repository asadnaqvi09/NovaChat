const syncService = require('../../modules/sync/sync.service');
const logger = require('../../utils/logger');

function registerSyncHandlers(_io, socket) {
  socket.on('sync:seq', async (_payload, ack) => {
    try {
      const data = await syncService.getLatestSeq(socket.data.userId);
      if (typeof ack === 'function') {
        ack({ success: true, data, error: null });
      }
    } catch (error) {
      logger.warn('sync:seq handler failed', {
        message: error.message,
        userId: socket.data?.userId,
      });
      if (typeof ack === 'function') {
        ack({
          success: false,
          data: null,
          error: { message: error.message || 'Sync seq failed', code: 'SYNC_SEQ_FAILED' },
        });
      }
    }
  });
}

module.exports = { registerSyncHandlers };
