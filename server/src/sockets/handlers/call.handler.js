const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const { callRoom } = require('../rooms');
const SOCKET_EVENTS = require('../events');
const callsService = require('../../modules/calls/calls.service');

function ackOk(ack, data) {
  if (typeof ack === 'function') {
    ack({ success: true, data, error: null });
  }
}

function ackFail(ack, error) {
  if (typeof ack === 'function') {
    ack({
      success: false,
      data: null,
      error: {
        message: error.message || 'Call signaling failed',
        code: error.code || 'CALL_SIGNAL_FAILED',
      },
    });
  }
}

function registerCallHandlers(_rootIo, socket) {
  const userId = socket.data.userId;
  const deviceId = socket.data.deviceId;

  socket.on('call:join', async (payload, ack) => {
    try {
      const callId = payload?.callId;
      if (!callId) {
        throw new ApiError(400, 'callId is required', 'VALIDATION_ERROR');
      }
      await callsService.assertCallParticipant(userId, callId);
      socket.join(callRoom(callId));
      ackOk(ack, { callId, joined: true });
    } catch (error) {
      logger.warn('call:join failed', { message: error.message, userId });
      ackFail(ack, error);
    }
  });

  socket.on('call:accept', async (payload, ack) => {
    try {
      const callId = payload?.callId;
      if (!callId) {
        throw new ApiError(400, 'callId is required', 'VALIDATION_ERROR');
      }
      const data = await callsService.acceptCall(userId, callId, deviceId);
      socket.join(callRoom(callId));
      ackOk(ack, data);
    } catch (error) {
      logger.warn('call:accept failed', { message: error.message, userId });
      ackFail(ack, error);
    }
  });

  socket.on('call:decline', async (payload, ack) => {
    try {
      const callId = payload?.callId;
      if (!callId) {
        throw new ApiError(400, 'callId is required', 'VALIDATION_ERROR');
      }
      const data = await callsService.declineCall(userId, callId);
      ackOk(ack, data);
    } catch (error) {
      logger.warn('call:decline failed', { message: error.message, userId });
      ackFail(ack, error);
    }
  });

  socket.on('call:end', async (payload, ack) => {
    try {
      const callId = payload?.callId;
      if (!callId) {
        throw new ApiError(400, 'callId is required', 'VALIDATION_ERROR');
      }
      const data = await callsService.endCall(userId, callId, payload?.reason || 'ended');
      socket.leave(callRoom(callId));
      ackOk(ack, data);
    } catch (error) {
      logger.warn('call:end failed', { message: error.message, userId });
      ackFail(ack, error);
    }
  });

  socket.on(SOCKET_EVENTS.CALL_OFFER, async (payload, ack) => {
    try {
      const callId = payload?.callId;
      if (!callId || !payload?.sdp) {
        throw new ApiError(400, 'callId and sdp are required', 'VALIDATION_ERROR');
      }
      await callsService.assertCallParticipant(userId, callId);
      const relay = {
        callId: String(callId),
        fromUserId: String(userId),
        targetUserId: payload.targetUserId ? String(payload.targetUserId) : null,
        sdp: payload.sdp,
      };
      callsService.relaySignal(callId, SOCKET_EVENTS.CALL_OFFER, relay, socket.id);
      ackOk(ack, { relayed: true });
    } catch (error) {
      logger.warn('call:offer failed', { message: error.message, userId });
      ackFail(ack, error);
    }
  });

  socket.on(SOCKET_EVENTS.CALL_ANSWER, async (payload, ack) => {
    try {
      const callId = payload?.callId;
      if (!callId || !payload?.sdp) {
        throw new ApiError(400, 'callId and sdp are required', 'VALIDATION_ERROR');
      }
      await callsService.assertCallParticipant(userId, callId);
      const relay = {
        callId: String(callId),
        fromUserId: String(userId),
        targetUserId: payload.targetUserId ? String(payload.targetUserId) : null,
        sdp: payload.sdp,
      };
      callsService.relaySignal(callId, SOCKET_EVENTS.CALL_ANSWER, relay, socket.id);
      ackOk(ack, { relayed: true });
    } catch (error) {
      logger.warn('call:answer failed', { message: error.message, userId });
      ackFail(ack, error);
    }
  });

  socket.on(SOCKET_EVENTS.CALL_CANDIDATE, async (payload, ack) => {
    try {
      const callId = payload?.callId;
      if (!callId || !payload?.candidate) {
        throw new ApiError(400, 'callId and candidate are required', 'VALIDATION_ERROR');
      }
      await callsService.assertCallParticipant(userId, callId);
      const relay = {
        callId: String(callId),
        fromUserId: String(userId),
        targetUserId: payload.targetUserId ? String(payload.targetUserId) : null,
        candidate: payload.candidate,
      };
      callsService.relaySignal(callId, SOCKET_EVENTS.CALL_CANDIDATE, relay, socket.id);
      ackOk(ack, { relayed: true });
    } catch (error) {
      logger.warn('call:candidate failed', { message: error.message, userId });
      ackFail(ack, error);
    }
  });
}

module.exports = { registerCallHandlers };
