const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const SOCKET_EVENTS = require('../events');
const { chatRoom } = require('../rooms');
const messagesService = require('../../modules/messages/messages.service');
const presenceService = require('../../modules/presence/presence.service');

function ackError(ack, error) {
  if (typeof ack !== 'function') return;
  ack({
    success: false,
    data: null,
    error: {
      message: error?.message || 'Socket error',
      code: error?.code || 'SOCKET_ERROR',
    },
  });
}

function ackSuccess(ack, data = {}) {
  if (typeof ack === 'function') {
    ack({ success: true, data, error: null });
  }
}

function registerTypingHandlers(io, socket) {
  const userId = socket.data?.userId;

  socket.on(SOCKET_EVENTS.TYPING_START, async (payload = {}, ack) => {
    try {
      const chatId = payload.chatId;
      if (!chatId) throw new ApiError(400, 'chatId is required', 'VALIDATION_ERROR');

      await messagesService.assertActiveMembership(chatId, userId);
      await presenceService.setTyping(chatId, userId);

      socket.to(chatRoom(chatId)).emit(SOCKET_EVENTS.TYPING_START, {
        chatId: String(chatId),
        userId: String(userId),
      });

      ackSuccess(ack, { chatId: String(chatId) });
    } catch (error) {
      logger.warn('typing:start failed', {
        message: error.message,
        userId,
        chatId: payload.chatId,
      });
      ackError(
        ack,
        error instanceof ApiError
          ? error
          : new ApiError(500, 'Failed to start typing', 'TYPING_START_FAILED'),
      );
    }
  });

  socket.on(SOCKET_EVENTS.TYPING_STOP, async (payload = {}, ack) => {
    try {
      const chatId = payload.chatId;
      if (!chatId) throw new ApiError(400, 'chatId is required', 'VALIDATION_ERROR');

      await messagesService.assertActiveMembership(chatId, userId);
      await presenceService.clearTyping(chatId, userId);

      socket.to(chatRoom(chatId)).emit(SOCKET_EVENTS.TYPING_STOP, {
        chatId: String(chatId),
        userId: String(userId),
      });

      ackSuccess(ack, { chatId: String(chatId) });
    } catch (error) {
      logger.warn('typing:stop failed', {
        message: error.message,
        userId,
        chatId: payload.chatId,
      });
      ackError(
        ack,
        error instanceof ApiError
          ? error
          : new ApiError(500, 'Failed to stop typing', 'TYPING_STOP_FAILED'),
      );
    }
  });

  socket.on(SOCKET_EVENTS.VOICE_RECORDING_START, async (payload = {}, ack) => {
    try {
      const chatId = payload.chatId;
      if (!chatId) throw new ApiError(400, 'chatId is required', 'VALIDATION_ERROR');

      await messagesService.assertActiveMembership(chatId, userId);
      await presenceService.setRecording(chatId, userId);

      socket.to(chatRoom(chatId)).emit(SOCKET_EVENTS.VOICE_RECORDING_START, {
        chatId: String(chatId),
        userId: String(userId),
      });

      ackSuccess(ack, { chatId: String(chatId) });
    } catch (error) {
      logger.warn('voice:recording:start failed', {
        message: error.message,
        userId,
        chatId: payload.chatId,
      });
      ackError(
        ack,
        error instanceof ApiError
          ? error
          : new ApiError(500, 'Failed to start recording indicator', 'RECORDING_START_FAILED'),
      );
    }
  });

  socket.on(SOCKET_EVENTS.VOICE_RECORDING_STOP, async (payload = {}, ack) => {
    try {
      const chatId = payload.chatId;
      if (!chatId) throw new ApiError(400, 'chatId is required', 'VALIDATION_ERROR');

      await messagesService.assertActiveMembership(chatId, userId);
      await presenceService.clearRecording(chatId, userId);

      socket.to(chatRoom(chatId)).emit(SOCKET_EVENTS.VOICE_RECORDING_STOP, {
        chatId: String(chatId),
        userId: String(userId),
      });

      ackSuccess(ack, { chatId: String(chatId) });
    } catch (error) {
      logger.warn('voice:recording:stop failed', {
        message: error.message,
        userId,
        chatId: payload.chatId,
      });
      ackError(
        ack,
        error instanceof ApiError
          ? error
          : new ApiError(500, 'Failed to stop recording indicator', 'RECORDING_STOP_FAILED'),
      );
    }
  });
}

module.exports = { registerTypingHandlers };
