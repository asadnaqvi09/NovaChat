const User = require('../../models/User');
const ChatMember = require('../../models/ChatMember');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const config = require('../../config');
const { getRedis } = require('../../config/redis');
const { userRoom } = require('../../sockets/rooms');
const SOCKET_EVENTS = require('../../sockets/events');
const {
  PRESENCE_GRACE_MS,
  TYPING_TTL_SECONDS,
  RECORDING_TTL_SECONDS,
  PRESENCE_SOCKETS_KEY,
  TYPING_KEY,
  RECORDING_KEY,
} = require('./presence.constants');

const memorySets = new Map();
const memoryTtl = new Map();
const pendingOfflineTimers = new Map();
let cachedStoreType = null;

function memorySetGet(key) {
  if (!memorySets.has(key)) memorySets.set(key, new Set());
  return memorySets.get(key);
}

function memoryTtlSet(key, value, ttlSeconds) {
  memoryTtl.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

function memoryTtlDel(key) {
  memoryTtl.delete(key);
}

async function resolveStore() {
  if (cachedStoreType === 'memory') {
    return { type: 'memory' };
  }
  if (cachedStoreType === 'redis') {
    return { type: 'redis', redis: getRedis() };
  }

  try {
    const redis = getRedis();
    if (redis.status !== 'ready' && redis.status !== 'connecting') {
      await redis.connect().catch(() => {});
    }
    await redis.ping();
    cachedStoreType = 'redis';
    return { type: 'redis', redis };
  } catch (error) {
    if (config.env === 'production') {
      logger.error('Redis unavailable for presence in production', {
        message: error.message,
      });
      throw new ApiError(503, 'Presence service unavailable', 'REDIS_UNAVAILABLE');
    }
    cachedStoreType = 'memory';
    logger.warn('Redis unavailable — using in-memory presence store (development only)', {
      message: error.message,
    });
    return { type: 'memory' };
  }
}

async function addPresenceSocket(userId, socketId) {
  const store = await resolveStore();
  const key = PRESENCE_SOCKETS_KEY(userId);
  if (store.type === 'memory') {
    memorySetGet(key).add(socketId);
    return memorySetGet(key).size;
  }
  await store.redis.sadd(key, socketId);
  return store.redis.scard(key);
}

async function removePresenceSocket(userId, socketId) {
  const store = await resolveStore();
  const key = PRESENCE_SOCKETS_KEY(userId);
  if (store.type === 'memory') {
    const set = memorySetGet(key);
    set.delete(socketId);
    if (set.size === 0) memorySets.delete(key);
    return set.size;
  }
  await store.redis.srem(key, socketId);
  const count = await store.redis.scard(key);
  if (count === 0) await store.redis.del(key);
  return count;
}

async function getPresenceSocketCount(userId) {
  const store = await resolveStore();
  const key = PRESENCE_SOCKETS_KEY(userId);
  if (store.type === 'memory') {
    return memorySetGet(key).size;
  }
  return store.redis.scard(key);
}

async function isUserOnline(userId) {
  const count = await getPresenceSocketCount(userId);
  return count > 0;
}

async function setTyping(chatId, userId) {
  const store = await resolveStore();
  const key = TYPING_KEY(chatId, userId);
  if (store.type === 'memory') {
    memoryTtlSet(key, '1', TYPING_TTL_SECONDS);
    return;
  }
  await store.redis.set(key, '1', 'EX', TYPING_TTL_SECONDS);
}

async function clearTyping(chatId, userId) {
  const store = await resolveStore();
  const key = TYPING_KEY(chatId, userId);
  if (store.type === 'memory') {
    memoryTtlDel(key);
    return;
  }
  await store.redis.del(key);
}

async function setRecording(chatId, userId) {
  const store = await resolveStore();
  const key = RECORDING_KEY(chatId, userId);
  if (store.type === 'memory') {
    memoryTtlSet(key, '1', RECORDING_TTL_SECONDS);
    return;
  }
  await store.redis.set(key, '1', 'EX', RECORDING_TTL_SECONDS);
}

async function clearRecording(chatId, userId) {
  const store = await resolveStore();
  const key = RECORDING_KEY(chatId, userId);
  if (store.type === 'memory') {
    memoryTtlDel(key);
    return;
  }
  await store.redis.del(key);
}

async function findPeerUserIds(userId) {
  const memberships = await ChatMember.find({
    userId,
    leftAt: null,
  })
    .select('chatId')
    .lean();

  if (memberships.length === 0) return [];

  const chatIds = memberships.map((m) => m.chatId);
  const peers = await ChatMember.find({
    chatId: { $in: chatIds },
    userId: { $ne: userId },
    leftAt: null,
  })
    .select('userId')
    .lean();

  return [...new Set(peers.map((p) => String(p.userId)))];
}

function buildPresencePayload(user, { isOnline, lastSeenAt }) {
  const payload = {
    userId: user._id.toString(),
    isOnline: Boolean(isOnline),
    lastSeenVisible: Boolean(user.lastSeenVisible),
  };

  if (user.lastSeenVisible && lastSeenAt) {
    payload.lastSeenAt = lastSeenAt instanceof Date ? lastSeenAt.toISOString() : lastSeenAt;
  } else if (user.lastSeenVisible && user.lastSeenAt && !isOnline) {
    payload.lastSeenAt =
      user.lastSeenAt instanceof Date
        ? user.lastSeenAt.toISOString()
        : user.lastSeenAt;
  } else {
    payload.lastSeenAt = null;
  }

  return payload;
}

async function broadcastPresence(io, userId, { isOnline, lastSeenAt }) {
  try {
    const user = await User.findById(userId).select(
      'lastSeenAt lastSeenVisible isOnline',
    );
    if (!user) return;

    const payload = buildPresencePayload(user, { isOnline, lastSeenAt });
    const peerIds = await findPeerUserIds(userId);

    for (const peerId of peerIds) {
      io.to(userRoom(peerId)).emit(SOCKET_EVENTS.PRESENCE_UPDATE, payload);
    }

    io.to(userRoom(userId)).emit(SOCKET_EVENTS.PRESENCE_UPDATE, payload);
  } catch (error) {
    logger.error('broadcastPresence failed', {
      message: error.message,
      userId,
    });
  }
}

async function markUserOnlineInDb(userId) {
  await User.updateOne(
    { _id: userId },
    { $set: { isOnline: true } },
  );
}

async function markUserOfflineInDb(userId, lastSeenAt) {
  await User.updateOne(
    { _id: userId },
    {
      $set: {
        isOnline: false,
        lastSeenAt,
      },
    },
  );
}

function cancelPendingOffline(userId) {
  const key = String(userId);
  const timer = pendingOfflineTimers.get(key);
  if (timer) {
    clearTimeout(timer);
    pendingOfflineTimers.delete(key);
  }
}

async function handleSocketConnected(io, userId, socketId) {
  try {
    cancelPendingOffline(userId);
    const previousCount = await getPresenceSocketCount(userId);
    await addPresenceSocket(userId, socketId);

    if (previousCount === 0) {
      await markUserOnlineInDb(userId);
      await broadcastPresence(io, userId, {
        isOnline: true,
        lastSeenAt: null,
      });
      logger.debug('User presence online', { userId });
    }
  } catch (error) {
    logger.error('handleSocketConnected presence failed', {
      message: error.message,
      userId,
    });
  }
}

async function finalizeOffline(io, userId) {
  try {
    const stillOnline = await isUserOnline(userId);
    if (stillOnline) return;

    const lastSeenAt = new Date();
    await markUserOfflineInDb(userId, lastSeenAt);
    await broadcastPresence(io, userId, {
      isOnline: false,
      lastSeenAt,
    });
    logger.debug('User presence offline', { userId, lastSeenAt });
  } catch (error) {
    if (error?.name === 'MongoNotConnectedError') return;
    if (String(error?.message || '').includes('Client must be connected')) return;
    logger.error('finalizeOffline failed', {
      message: error.message,
      userId,
    });
  }
}

async function handleSocketDisconnected(io, userId, socketId) {
  try {
    await removePresenceSocket(userId, socketId);
    const remaining = await getPresenceSocketCount(userId);
    if (remaining > 0) return;

    cancelPendingOffline(userId);
    const key = String(userId);
    const timer = setTimeout(() => {
      pendingOfflineTimers.delete(key);
      finalizeOffline(io, userId).catch((error) => {
        if (error?.name === 'MongoNotConnectedError') return;
        if (String(error?.message || '').includes('Client must be connected')) return;
        logger.error('finalizeOffline failed', {
          message: error.message,
          userId,
        });
      });
    }, PRESENCE_GRACE_MS);
    pendingOfflineTimers.set(key, timer);
  } catch (error) {
    logger.error('handleSocketDisconnected presence failed', {
      message: error.message,
      userId,
    });
  }
}

async function getPresenceForUser(viewerId, targetUserId) {
  const target = await User.findById(targetUserId);
  if (!target) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }

  const online = await isUserOnline(targetUserId);
  return buildPresencePayload(target, {
    isOnline: online,
    lastSeenAt: online ? null : target.lastSeenAt,
  });
}

module.exports = {
  handleSocketConnected,
  handleSocketDisconnected,
  setTyping,
  clearTyping,
  setRecording,
  clearRecording,
  isUserOnline,
  getPresenceForUser,
  broadcastPresence,
  findPeerUserIds,
  PRESENCE_GRACE_MS,
  TYPING_TTL_SECONDS,
};
