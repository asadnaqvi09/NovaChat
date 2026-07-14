const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const presenceService = require('../../modules/presence/presence.service');

function registerPresenceHandlers(io, socket) {
  const userId = socket.data?.userId;
  if (!userId) return;

  presenceService
    .handleSocketConnected(io, userId, socket.id)
    .catch((error) => {
      logger.warn('presence connect failed', {
        message: error.message,
        userId,
      });
    });

  socket.on('disconnect', () => {
    presenceService
      .handleSocketDisconnected(io, userId, socket.id)
      .catch((error) => {
        logger.warn('presence disconnect failed', {
          message: error.message,
          userId,
        });
      });
  });

  socket.on('presence:get', async (payload = {}, ack) => {
    try {
      const targetUserId = payload.userId;
      if (!targetUserId) {
        throw new ApiError(400, 'userId is required', 'VALIDATION_ERROR');
      }
      const presence = await presenceService.getPresenceForUser(userId, targetUserId);
      if (typeof ack === 'function') {
        ack({ success: true, data: { presence }, error: null });
      }
    } catch (error) {
      logger.warn('presence:get failed', {
        message: error.message,
        userId,
      });
      if (typeof ack === 'function') {
        ack({
          success: false,
          data: null,
          error: {
            message: error?.message || 'Presence lookup failed',
            code: error?.code || 'PRESENCE_GET_FAILED',
          },
        });
      }
    }
  });
}

module.exports = { registerPresenceHandlers };
