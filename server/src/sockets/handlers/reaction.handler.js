const logger = require('../../utils/logger');
const SOCKET_EVENTS = require('../events');
const ApiError = require('../../utils/ApiError');
const extrasService = require('../../modules/messages/messages.extras.service');

function ackError(ack, error) {
  const payload = {
    success: false,
    data: null,
    error: {
      message: error?.message || 'Socket error',
      code: error?.code || 'SOCKET_ERROR',
    },
  };
  if (typeof ack === 'function') ack(payload);
}

function ackSuccess(ack, data) {
  if (typeof ack === 'function') {
    ack({ success: true, data, error: null });
  }
}

function registerReactionHandlers(_io, socket) {
  socket.on(SOCKET_EVENTS.REACTION_UPDATE, async (payload = {}, ack) => {
    try {
      const result = await extrasService.addReaction(
        socket.data.userId,
        payload.messageId,
        payload.emoji,
      );
      ackSuccess(ack, result);
    } catch (error) {
      logger.warn('reaction:update failed', {
        message: error.message,
        userId: socket.data?.userId,
      });
      ackError(
        ack,
        error instanceof ApiError
          ? error
          : new ApiError(500, 'Failed to update reaction', 'REACTION_ADD_FAILED'),
      );
    }
  });

  socket.on(SOCKET_EVENTS.REACTION_REMOVE, async (payload = {}, ack) => {
    try {
      const result = await extrasService.removeReaction(
        socket.data.userId,
        payload.messageId,
      );
      ackSuccess(ack, result);
    } catch (error) {
      logger.warn('reaction:remove failed', {
        message: error.message,
        userId: socket.data?.userId,
      });
      ackError(
        ack,
        error instanceof ApiError
          ? error
          : new ApiError(500, 'Failed to remove reaction', 'REACTION_REMOVE_FAILED'),
      );
    }
  });
}

module.exports = { registerReactionHandlers };
