const Call = require('../../models/Call');
const CallParticipant = require('../../models/CallParticipant');
const Chat = require('../../models/Chat');
const ChatMember = require('../../models/ChatMember');
const User = require('../../models/User');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const { getIo } = require('../../sockets/io');
const { callRoom, userRoom } = require('../../sockets/rooms');
const SOCKET_EVENTS = require('../../sockets/events');
const { buildIceServers } = require('./ice.service');
const {
  MAX_GROUP_PARTICIPANTS,
  RING_TIMEOUT_MS,
} = require('./calls.constants');

const ringTimers = new Map();

function getCallsNsp() {
  const io = getIo();
  if (!io) return null;
  return io.of('/calls');
}

function emitToUser(userId, event, payload) {
  const nsp = getCallsNsp();
  if (!nsp) return;
  nsp.to(userRoom(userId)).emit(event, payload);
}

function emitToCall(callId, event, payload, excludeSocketId = null) {
  const nsp = getCallsNsp();
  if (!nsp) return;
  if (excludeSocketId) {
    nsp.to(callRoom(callId)).except(excludeSocketId).emit(event, payload);
    return;
  }
  nsp.to(callRoom(callId)).emit(event, payload);
}

function clearRingTimer(callId) {
  const timer = ringTimers.get(String(callId));
  if (timer) {
    clearTimeout(timer);
    ringTimers.delete(String(callId));
  }
}

async function hydrateParticipants(callId) {
  const rows = await CallParticipant.find({ callId });
  const userIds = rows.map((r) => r.userId);
  const users = await User.find({ _id: { $in: userIds } });
  const byId = new Map(users.map((u) => [u._id.toString(), u.toPublicJSON()]));
  return rows.map((row) => row.toParticipantJSON(byId.get(row.userId.toString()) || null));
}

async function toCallPayload(call) {
  const participants = await hydrateParticipants(call._id);
  return call.toCallJSON({ participants });
}

async function assertActiveMembership(chatId, userId) {
  const membership = await ChatMember.findOne({
    chatId,
    userId,
    leftAt: null,
  });
  if (!membership) {
    throw new ApiError(403, 'Not a member of this chat', 'NOT_CHAT_MEMBER');
  }
  return membership;
}

async function loadActiveCallForUser(userId) {
  const activePart = await CallParticipant.findOne({
    userId,
    status: { $in: ['invited', 'ringing', 'accepted'] },
  }).sort({ createdAt: -1 });

  if (!activePart) return null;

  const call = await Call.findById(activePart.callId);
  if (!call || ['ended', 'missed', 'declined'].includes(call.status)) {
    return null;
  }
  return call;
}

async function createCall(userId, { chatId, type = 'voice' }) {
  try {
    const chat = await Chat.findById(chatId);
    if (!chat) {
      throw new ApiError(404, 'Chat not found', 'CHAT_NOT_FOUND');
    }

    await assertActiveMembership(chatId, userId);

    const existing = await loadActiveCallForUser(userId);
    if (existing) {
      throw new ApiError(409, 'You already have an active call', 'CALL_ALREADY_ACTIVE');
    }

    const members = await ChatMember.find({ chatId, leftAt: null }).select('userId');
    if (members.length < 2) {
      throw new ApiError(400, 'Chat needs at least two members to call', 'CALL_NO_PEER');
    }

    const scope = chat.type === 'group' ? 'group' : 'direct';
    if (scope === 'group' && members.length > MAX_GROUP_PARTICIPANTS) {
      throw new ApiError(
        400,
        `Group calls support up to ${MAX_GROUP_PARTICIPANTS} participants`,
        'CALL_GROUP_LIMIT',
      );
    }

    const call = await Call.create({
      chatId,
      initiatorId: userId,
      type: type === 'video' ? 'video' : 'voice',
      scope,
      status: 'ringing',
      startedAt: new Date(),
    });

    const participantDocs = members.map((m) => {
      const isCaller = String(m.userId) === String(userId);
      return {
        callId: call._id,
        userId: m.userId,
        role: isCaller ? 'caller' : scope === 'direct' ? 'callee' : 'participant',
        status: isCaller ? 'accepted' : 'ringing',
        joinedAt: isCaller ? new Date() : null,
      };
    });

    await CallParticipant.insertMany(participantDocs);
    const payload = await toCallPayload(call);

    for (const member of members) {
      if (String(member.userId) === String(userId)) continue;
      emitToUser(member.userId, SOCKET_EVENTS.CALL_INCOMING, { call: payload });
    }

    try {
      const caller = await User.findById(userId).select('displayName');
      const notificationsService = require('../notifications/notifications.service');
      const calleeIds = members
        .filter((m) => String(m.userId) !== String(userId))
        .map((m) => m.userId);
      notificationsService
        .notifyIncomingCall({
          call: payload,
          calleeUserIds: calleeIds,
          callerName: caller?.displayName || 'Someone',
        })
        .catch((error) => {
          logger.warn('notifyIncomingCall enqueue failed', {
            message: error.message,
            callId: String(call._id),
          });
        });
    } catch (error) {
      logger.warn('notifyIncomingCall hook failed', { message: error.message });
    }

    scheduleRingTimeout(call._id);

    logger.info('Call created', {
      callId: String(call._id),
      userId: String(userId),
      chatId: String(chatId),
      type: call.type,
      scope: call.scope,
    });

    return { call: payload };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('createCall failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to start call', 'CALL_CREATE_FAILED');
  }
}

function scheduleRingTimeout(callId) {
  clearRingTimer(callId);
  const timer = setTimeout(() => {
    missCall(callId).catch((err) => {
      logger.warn('ring timeout missCall failed', {
        message: err.message,
        callId: String(callId),
      });
    });
  }, RING_TIMEOUT_MS);
  if (typeof timer.unref === 'function') timer.unref();
  ringTimers.set(String(callId), timer);
}

async function missCall(callId) {
  const call = await Call.findById(callId);
  if (!call || call.status !== 'ringing') return null;

  call.status = 'missed';
  call.endedAt = new Date();
  call.endReason = 'timeout';
  await call.save();

  await CallParticipant.updateMany(
    { callId, status: { $in: ['invited', 'ringing'] } },
    { $set: { status: 'missed', leftAt: new Date() } },
  );

  clearRingTimer(callId);
  const payload = await toCallPayload(call);
  emitToCall(callId, SOCKET_EVENTS.CALL_END, {
    callId: String(callId),
    call: payload,
    reason: 'missed',
  });

  const parts = await CallParticipant.find({ callId });
  for (const part of parts) {
    emitToUser(part.userId, SOCKET_EVENTS.CALL_END, {
      callId: String(callId),
      call: payload,
      reason: 'missed',
    });
  }

  return payload;
}

async function acceptCall(userId, callId, deviceId = null) {
  try {
    const call = await Call.findById(callId);
    if (!call) {
      throw new ApiError(404, 'Call not found', 'CALL_NOT_FOUND');
    }
    if (call.status === 'ended' || call.status === 'missed' || call.status === 'declined') {
      throw new ApiError(409, 'Call is already finished', 'CALL_ALREADY_ENDED');
    }

    const participant = await CallParticipant.findOne({ callId, userId });
    if (!participant) {
      throw new ApiError(403, 'Not a participant of this call', 'NOT_CALL_PARTICIPANT');
    }

    if (call.status === 'connected' && participant.status === 'accepted') {
      return { call: await toCallPayload(call) };
    }

    if (call.status === 'ringing') {
      clearRingTimer(callId);
      call.status = 'connected';
      call.connectedAt = new Date();
      await call.save();
    } else if (call.scope === 'group' && call.status === 'connected') {
      const acceptedCount = await CallParticipant.countDocuments({
        callId,
        status: 'accepted',
      });
      if (acceptedCount >= MAX_GROUP_PARTICIPANTS) {
        throw new ApiError(
          400,
          `Group call is full (${MAX_GROUP_PARTICIPANTS} max)`,
          'CALL_GROUP_FULL',
        );
      }
    } else if (call.scope === 'direct' && call.status === 'connected') {
      throw new ApiError(409, 'Call already answered on another device', 'CALL_ALREADY_ANSWERED');
    }

    participant.status = 'accepted';
    participant.joinedAt = participant.joinedAt || new Date();
    if (deviceId) participant.deviceId = deviceId;
    await participant.save();

    if (call.scope === 'direct') {
      await CallParticipant.updateMany(
        {
          callId,
          userId: { $ne: userId },
          role: { $ne: 'caller' },
          status: { $in: ['invited', 'ringing'] },
        },
        { $set: { status: 'missed', leftAt: new Date() } },
      );
    }

    const payload = await toCallPayload(call);
    const acceptEvent = {
      callId: String(callId),
      userId: String(userId),
      call: payload,
    };

    emitToCall(callId, SOCKET_EVENTS.CALL_ACCEPT, acceptEvent);
    const parts = await CallParticipant.find({ callId });
    for (const part of parts) {
      emitToUser(part.userId, SOCKET_EVENTS.CALL_ACCEPT, acceptEvent);
    }

    logger.info('Call accepted', {
      callId: String(callId),
      userId: String(userId),
    });

    return { call: payload };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('acceptCall failed', { message: error.message, userId, callId });
    throw new ApiError(500, 'Failed to accept call', 'CALL_ACCEPT_FAILED');
  }
}

async function declineCall(userId, callId) {
  try {
    const call = await Call.findById(callId);
    if (!call) {
      throw new ApiError(404, 'Call not found', 'CALL_NOT_FOUND');
    }

    const participant = await CallParticipant.findOne({ callId, userId });
    if (!participant) {
      throw new ApiError(403, 'Not a participant of this call', 'NOT_CALL_PARTICIPANT');
    }

    participant.status = 'declined';
    participant.leftAt = new Date();
    await participant.save();

    if (call.scope === 'direct' && call.status === 'ringing') {
      clearRingTimer(callId);
      call.status = 'declined';
      call.endedAt = new Date();
      call.endReason = 'declined';
      await call.save();

      const payload = await toCallPayload(call);
      const endEvent = {
        callId: String(callId),
        call: payload,
        reason: 'declined',
        declinedBy: String(userId),
      };
      emitToCall(callId, SOCKET_EVENTS.CALL_END, endEvent);
      const parts = await CallParticipant.find({ callId });
      for (const part of parts) {
        emitToUser(part.userId, SOCKET_EVENTS.CALL_END, endEvent);
      }
      return { call: payload };
    }

    const payload = await toCallPayload(call);
    emitToCall(callId, SOCKET_EVENTS.CALL_END, {
      callId: String(callId),
      call: payload,
      reason: 'participant_declined',
      declinedBy: String(userId),
    });
    return { call: payload };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('declineCall failed', { message: error.message, userId, callId });
    throw new ApiError(500, 'Failed to decline call', 'CALL_DECLINE_FAILED');
  }
}

async function endCall(userId, callId, reason = 'ended') {
  try {
    const call = await Call.findById(callId);
    if (!call) {
      throw new ApiError(404, 'Call not found', 'CALL_NOT_FOUND');
    }

    const participant = await CallParticipant.findOne({ callId, userId });
    if (!participant) {
      throw new ApiError(403, 'Not a participant of this call', 'NOT_CALL_PARTICIPANT');
    }

    if (['ended', 'missed', 'declined'].includes(call.status)) {
      return { call: await toCallPayload(call) };
    }

    clearRingTimer(callId);

    if (call.scope === 'group' && call.status === 'connected') {
      participant.status = 'left';
      participant.leftAt = new Date();
      await participant.save();

      const remaining = await CallParticipant.countDocuments({
        callId,
        status: 'accepted',
      });

      if (remaining <= 1) {
        call.status = 'ended';
        call.endedAt = new Date();
        call.endReason = reason;
        await call.save();
        await CallParticipant.updateMany(
          { callId, status: 'accepted' },
          { $set: { status: 'left', leftAt: new Date() } },
        );
      }

      const payload = await toCallPayload(call);
      const endEvent = {
        callId: String(callId),
        call: payload,
        reason,
        endedBy: String(userId),
      };
      emitToCall(callId, SOCKET_EVENTS.CALL_END, endEvent);
      const parts = await CallParticipant.find({ callId });
      for (const part of parts) {
        emitToUser(part.userId, SOCKET_EVENTS.CALL_END, endEvent);
      }
      return { call: payload };
    }

    call.status = call.status === 'ringing' ? 'missed' : 'ended';
    if (call.status === 'missed') {
      call.endReason = reason === 'ended' ? 'cancelled' : reason;
    } else {
      call.endReason = reason;
    }
    call.endedAt = new Date();
    await call.save();

    await CallParticipant.updateMany(
      { callId, status: { $in: ['invited', 'ringing', 'accepted'] } },
      { $set: { status: call.status === 'missed' ? 'missed' : 'left', leftAt: new Date() } },
    );

    const payload = await toCallPayload(call);
    const endEvent = {
      callId: String(callId),
      call: payload,
      reason: call.endReason,
      endedBy: String(userId),
    };
    emitToCall(callId, SOCKET_EVENTS.CALL_END, endEvent);
    const parts = await CallParticipant.find({ callId });
    for (const part of parts) {
      emitToUser(part.userId, SOCKET_EVENTS.CALL_END, endEvent);
    }

    logger.info('Call ended', {
      callId: String(callId),
      userId: String(userId),
      status: call.status,
    });

    return { call: payload };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('endCall failed', { message: error.message, userId, callId });
    throw new ApiError(500, 'Failed to end call', 'CALL_END_FAILED');
  }
}

async function getCallById(userId, callId) {
  try {
    const participant = await CallParticipant.findOne({ callId, userId });
    if (!participant) {
      throw new ApiError(404, 'Call not found', 'CALL_NOT_FOUND');
    }
    const call = await Call.findById(callId);
    if (!call) {
      throw new ApiError(404, 'Call not found', 'CALL_NOT_FOUND');
    }
    return { call: await toCallPayload(call) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('getCallById failed', { message: error.message, userId, callId });
    throw new ApiError(500, 'Failed to load call', 'CALL_LOAD_FAILED');
  }
}

async function listCallHistory(userId, { limit = 40 } = {}) {
  try {
    const pageLimit = Math.min(Math.max(Number(limit) || 40, 1), 100);
    const parts = await CallParticipant.find({ userId })
      .sort({ createdAt: -1 })
      .limit(pageLimit);

    const callIds = parts.map((p) => p.callId);
    const calls = await Call.find({ _id: { $in: callIds } });
    const byId = new Map(calls.map((c) => [c._id.toString(), c]));

    const history = [];
    for (const part of parts) {
      const call = byId.get(part.callId.toString());
      if (!call) continue;
      const payload = await toCallPayload(call);
      history.push({
        ...payload,
        myParticipantStatus: part.status,
        direction: String(call.initiatorId) === String(userId) ? 'outgoing' : 'incoming',
      });
    }

    return { calls: history };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('listCallHistory failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to load call history', 'CALL_HISTORY_FAILED');
  }
}

function getIceServersForUser(userId) {
  return buildIceServers(userId);
}

async function assertCallParticipant(userId, callId) {
  const participant = await CallParticipant.findOne({ callId, userId });
  if (!participant) {
    throw new ApiError(403, 'Not a participant of this call', 'NOT_CALL_PARTICIPANT');
  }
  const call = await Call.findById(callId);
  if (!call) {
    throw new ApiError(404, 'Call not found', 'CALL_NOT_FOUND');
  }
  return { call, participant };
}

function relaySignal(callId, event, payload, fromSocketId) {
  emitToCall(callId, event, payload, fromSocketId);
  if (payload?.targetUserId) {
    emitToUser(payload.targetUserId, event, payload);
  }
}

module.exports = {
  createCall,
  acceptCall,
  declineCall,
  endCall,
  getCallById,
  listCallHistory,
  getIceServersForUser,
  assertCallParticipant,
  relaySignal,
  emitToCall,
  emitToUser,
  toCallPayload,
  MAX_GROUP_PARTICIPANTS,
};
