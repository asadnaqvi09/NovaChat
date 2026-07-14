const SyncEvent = require('../../models/SyncEvent');
const User = require('../../models/User');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const { getIo } = require('../../sockets/io');
const { userRoom } = require('../../sockets/rooms');
const SOCKET_EVENTS = require('../../sockets/events');
const {
  SYNC_PAGE_DEFAULT,
  SYNC_PAGE_MAX,
} = require('./sync.constants');

async function nextSeqForUser(userId) {
  const updated = await User.findByIdAndUpdate(
    userId,
    { $inc: { syncSeq: 1 } },
    { returnDocument: 'after', select: 'syncSeq' },
  );
  if (!updated) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }
  return updated.syncSeq;
}

function emitSyncDelta(userId, eventJson) {
  try {
    const io = getIo();
    if (!io) return;
    io.to(userRoom(userId)).emit(SOCKET_EVENTS.SYNC_DELTA, eventJson);
  } catch (error) {
    logger.warn('emitSyncDelta failed', {
      message: error.message,
      userId: String(userId),
      seq: eventJson?.seq,
    });
  }
}

async function appendSyncEvent(userId, { entityType, entityId, action, payload = {} }) {
  try {
    const seq = await nextSeqForUser(userId);
    const doc = await SyncEvent.create({
      userId,
      entityType,
      entityId: String(entityId),
      action,
      payload,
      seq,
    });
    const eventJson = doc.toSyncJSON();
    emitSyncDelta(userId, eventJson);
    logger.info('SyncEvent appended', {
      userId: String(userId),
      action,
      seq,
      entityType,
      entityId: String(entityId),
    });
    return eventJson;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('appendSyncEvent failed', {
      message: error.message,
      userId: String(userId),
      action,
      entityType,
      entityId: String(entityId),
    });
    throw new ApiError(500, 'Failed to append sync event', 'SYNC_APPEND_FAILED');
  }
}

async function getEventsSince(userId, { since = 0, limit = SYNC_PAGE_DEFAULT } = {}) {
  try {
    const sinceSeq = Math.max(0, Number(since) || 0);
    const pageLimit = Math.min(
      Math.max(Number(limit) || SYNC_PAGE_DEFAULT, 1),
      SYNC_PAGE_MAX,
    );

    const [user, events] = await Promise.all([
      User.findById(userId).select('syncSeq'),
      SyncEvent.find({ userId, seq: { $gt: sinceSeq } })
        .sort({ seq: 1 })
        .limit(pageLimit + 1),
    ]);

    if (!user) {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }

    const latestSeq = user.syncSeq || 0;
    const hasMore = events.length > pageLimit;
    const page = hasMore ? events.slice(0, pageLimit) : events;
    const mapped = page.map((e) => e.toSyncJSON());
    const nextCursor = mapped.length ? mapped[mapped.length - 1].seq : sinceSeq;

    return {
      events: mapped,
      nextCursor,
      latestSeq,
      hasMore,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('getEventsSince failed', {
      message: error.message,
      userId: String(userId),
      since,
    });
    throw new ApiError(500, 'Failed to load sync events', 'SYNC_LOAD_FAILED');
  }
}

async function getLatestSeq(userId) {
  try {
    const user = await User.findById(userId).select('syncSeq');
    if (!user) {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }
    return { latestSeq: user.syncSeq || 0 };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('getLatestSeq failed', { message: error.message, userId: String(userId) });
    throw new ApiError(500, 'Failed to load sync seq', 'SYNC_SEQ_FAILED');
  }
}

async function appendSyncEventSafe(userId, eventInput) {
  try {
    return await appendSyncEvent(userId, eventInput);
  } catch (error) {
    logger.warn('appendSyncEventSafe suppressed', {
      message: error.message,
      userId: String(userId),
      action: eventInput?.action,
    });
    return null;
  }
}

module.exports = {
  appendSyncEvent,
  appendSyncEventSafe,
  getEventsSince,
  getLatestSeq,
  emitSyncDelta,
};
