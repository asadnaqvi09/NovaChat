const logger = require('../../utils/logger');
const SOCKET_EVENTS = require('../events');
const { chatRoom } = require('../rooms');
const messagesService = require('../../modules/messages/messages.service');
const ApiError = require('../../utils/ApiError');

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

function registerMessageHandlers(io, socket) {
  socket.on('chat:join', async (payload = {}, ack) => {
    try {
      const chatId = payload.chatId;
      await messagesService.assertActiveMembership(chatId, socket.data.userId);
      socket.join(chatRoom(chatId));
      ackSuccess(ack, { chatId: String(chatId) });
    } catch (error) {
      logger.warn('chat:join failed', {
        message: error.message,
        userId: socket.data?.userId,
      });
      ackError(ack, error instanceof ApiError ? error : new ApiError(500, 'Join failed'));
    }
  });

  socket.on('chat:leave', (payload = {}, ack) => {
    try {
      if (payload.chatId) {
        socket.leave(chatRoom(payload.chatId));
      }
      ackSuccess(ack, { chatId: payload.chatId || null });
    } catch (error) {
      ackError(ack, error);
    }
  });

  socket.on(SOCKET_EVENTS.MESSAGE_SEND, async (payload = {}, ack) => {
    try {
      const result = await messagesService.sendMessage(
        socket.data.userId,
        payload.chatId,
        payload,
      );
      ackSuccess(ack, {
        message: result.message,
        created: result.created,
      });
      if (typeof ack !== 'function') {
        socket.emit(SOCKET_EVENTS.MESSAGE_ACK, {
          message: result.message,
          created: result.created,
        });
      }
    } catch (error) {
      logger.warn('message:send failed', {
        message: error.message,
        code: error.code,
        userId: socket.data?.userId,
        chatId: payload.chatId,
      });
      ackError(
        ack,
        error instanceof ApiError
          ? error
          : new ApiError(500, 'Failed to send message', 'MESSAGE_SEND_FAILED'),
      );
    }
  });

  socket.on(SOCKET_EVENTS.MESSAGE_DELIVERED, async (payload = {}, ack) => {
    try {
      const result = await messagesService.markMessagesDelivered(socket.data.userId, {
        chatId: payload.chatId,
        messageIds: payload.messageIds || (payload.messageId ? [payload.messageId] : []),
      });
      ackSuccess(ack, result);
    } catch (error) {
      logger.warn('message:delivered failed', {
        message: error.message,
        userId: socket.data?.userId,
      });
      ackError(ack, error instanceof ApiError ? error : new ApiError(500, 'Delivered failed'));
    }
  });

  socket.on(SOCKET_EVENTS.MESSAGE_SEEN, async (payload = {}, ack) => {
    try {
      const result = await messagesService.markChatSeen(socket.data.userId, {
        chatId: payload.chatId,
        upToMessageId: payload.upToMessageId || payload.messageId || null,
      });
      ackSuccess(ack, result);
    } catch (error) {
      logger.warn('message:seen failed', {
        message: error.message,
        userId: socket.data?.userId,
      });
      ackError(ack, error instanceof ApiError ? error : new ApiError(500, 'Seen failed'));
    }
  });
}

module.exports = { registerMessageHandlers };
