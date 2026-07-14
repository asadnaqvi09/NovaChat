const crypto = require('crypto');
const mongoose = require('mongoose');
const Message = require('../../models/Message');
const MessageReaction = require('../../models/MessageReaction');
const StarredMessage = require('../../models/StarredMessage');
const ChatMember = require('../../models/ChatMember');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const { getIo } = require('../../sockets/io');
const { chatRoom, userRoom } = require('../../sockets/rooms');
const SOCKET_EVENTS = require('../../sockets/events');
const {
  ALLOWED_REACTION_EMOJIS,
  DELETE_EVERYONE_WINDOW_MS,
  MAX_FORWARD_CHATS,
} = require('./messages.constants');
const {
  assertActiveMembership,
  hydrateMessages,
  sendMessage,
} = require('./messages.service');
const { appendSyncEventSafe } = require('../sync/sync.service');
const { SYNC_ENTITY, SYNC_ACTION } = require('../sync/sync.constants');

function emitToChat(chatId, event, payload) {
  const io = getIo();
  if (!io) return;
  io.to(chatRoom(chatId)).emit(event, payload);
}

async function loadMessageForMember(userId, messageId) {
  if (!mongoose.isValidObjectId(messageId)) {
    throw new ApiError(400, 'Invalid message id', 'INVALID_MESSAGE_ID');
  }
  const message = await Message.findById(messageId);
  if (!message) {
    throw new ApiError(404, 'Message not found', 'MESSAGE_NOT_FOUND');
  }
  await assertActiveMembership(message.chatId, userId);
  if ((message.deletedForUserIds || []).some((id) => String(id) === String(userId))) {
    throw new ApiError(404, 'Message not found', 'MESSAGE_NOT_FOUND');
  }
  return message;
}

async function addReaction(userId, messageId, emoji) {
  try {
    if (!ALLOWED_REACTION_EMOJIS.includes(emoji)) {
      throw new ApiError(400, 'Unsupported reaction emoji', 'INVALID_REACTION');
    }

    const message = await loadMessageForMember(userId, messageId);
    if (message.deletedForEveryone) {
      throw new ApiError(400, 'Cannot react to a deleted message', 'MESSAGE_DELETED');
    }

    const existing = await MessageReaction.findOne({ messageId, userId });
    if (existing && existing.emoji === emoji) {
      const [hydrated] = await hydrateMessages([message], userId);
      return { message: hydrated, created: false };
    }

    if (existing) {
      existing.emoji = emoji;
      await existing.save();
    } else {
      await MessageReaction.create({ messageId, userId, emoji });
    }

    const [hydrated] = await hydrateMessages([message], userId);
    const payload = {
      chatId: String(message.chatId),
      messageId: String(messageId),
      userId: String(userId),
      emoji,
      reactions: hydrated.reactions,
    };
    emitToChat(message.chatId, SOCKET_EVENTS.REACTION_UPDATE, payload);

    logger.info('Reaction added', { messageId: String(messageId), userId: String(userId), emoji });
    return { message: hydrated, created: !existing };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.code === 11000) {
      const message = await Message.findById(messageId);
      const [hydrated] = await hydrateMessages([message], userId);
      return { message: hydrated, created: false };
    }
    logger.error('addReaction failed', { message: error.message, userId, messageId });
    throw new ApiError(500, 'Failed to add reaction', 'REACTION_ADD_FAILED');
  }
}

async function removeReaction(userId, messageId) {
  try {
    const message = await loadMessageForMember(userId, messageId);
    await MessageReaction.deleteOne({ messageId, userId });
    const [hydrated] = await hydrateMessages([message], userId);
    const payload = {
      chatId: String(message.chatId),
      messageId: String(messageId),
      userId: String(userId),
      reactions: hydrated.reactions,
    };
    emitToChat(message.chatId, SOCKET_EVENTS.REACTION_REMOVE, payload);
    logger.info('Reaction removed', { messageId: String(messageId), userId: String(userId) });
    return { message: hydrated };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('removeReaction failed', { message: error.message, userId, messageId });
    throw new ApiError(500, 'Failed to remove reaction', 'REACTION_REMOVE_FAILED');
  }
}

async function starMessage(userId, messageId) {
  try {
    const message = await loadMessageForMember(userId, messageId);
    if (message.deletedForEveryone) {
      throw new ApiError(400, 'Cannot star a deleted message', 'MESSAGE_DELETED');
    }

    await StarredMessage.findOneAndUpdate(
      { userId, messageId },
      {
        userId,
        messageId,
        chatId: message.chatId,
        starredAt: new Date(),
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    );

    await appendSyncEventSafe(userId, {
      entityType: SYNC_ENTITY.MESSAGE,
      entityId: messageId,
      action: SYNC_ACTION.MESSAGE_STAR,
      payload: {
        messageId: String(messageId),
        chatId: String(message.chatId),
        starred: true,
      },
    });

    const [hydrated] = await hydrateMessages([message], userId);
    return { message: hydrated };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('starMessage failed', { message: error.message, userId, messageId });
    throw new ApiError(500, 'Failed to star message', 'MESSAGE_STAR_FAILED');
  }
}

async function unstarMessage(userId, messageId) {
  try {
    const message = await loadMessageForMember(userId, messageId);
    await StarredMessage.deleteOne({ userId, messageId });

    await appendSyncEventSafe(userId, {
      entityType: SYNC_ENTITY.MESSAGE,
      entityId: messageId,
      action: SYNC_ACTION.MESSAGE_UNSTAR,
      payload: {
        messageId: String(messageId),
        chatId: String(message.chatId),
        starred: false,
      },
    });

    const [hydrated] = await hydrateMessages([message], userId);
    return { message: hydrated };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('unstarMessage failed', { message: error.message, userId, messageId });
    throw new ApiError(500, 'Failed to unstar message', 'MESSAGE_UNSTAR_FAILED');
  }
}

async function listStarredMessages(userId, { limit = 50 } = {}) {
  try {
    const pageLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const stars = await StarredMessage.find({ userId })
      .sort({ starredAt: -1 })
      .limit(pageLimit);

    const messageIds = stars.map((s) => s.messageId);
    const messages = await Message.find({
      _id: { $in: messageIds },
      deletedForUserIds: { $ne: userId },
    });
    const byId = new Map(messages.map((m) => [m._id.toString(), m]));
    const ordered = stars
      .map((s) => byId.get(s.messageId.toString()))
      .filter(Boolean);

    const hydrated = await hydrateMessages(ordered, userId);
    return { messages: hydrated };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('listStarredMessages failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to load starred messages', 'STARRED_LIST_FAILED');
  }
}

async function forwardMessage(userId, messageId, toChatIds) {
  try {
    const uniqueChatIds = [...new Set((toChatIds || []).map(String))];
    if (!uniqueChatIds.length) {
      throw new ApiError(400, 'Provide at least one destination chat', 'FORWARD_EMPTY');
    }
    if (uniqueChatIds.length > MAX_FORWARD_CHATS) {
      throw new ApiError(
        400,
        `You can forward to at most ${MAX_FORWARD_CHATS} chats`,
        'FORWARD_LIMIT',
      );
    }

    const source = await loadMessageForMember(userId, messageId);
    if (source.deletedForEveryone) {
      throw new ApiError(400, 'Cannot forward a deleted message', 'MESSAGE_DELETED');
    }

    const created = [];
    for (const chatId of uniqueChatIds) {
      await assertActiveMembership(chatId, userId);
      const result = await sendMessage(userId, chatId, {
        clientMessageId: crypto.randomUUID(),
        type: source.type,
        text: source.plaintextPreview || '',
        ciphertext: source.ciphertext,
        metadata: {
          ...(source.metadata || {}),
          forwarded: true,
        },
        forwardedFromMessageId: source._id.toString(),
      });
      created.push(result.message);
    }

    logger.info('Message forwarded', {
      messageId: String(messageId),
      userId: String(userId),
      count: created.length,
    });
    return { messages: created, count: created.length };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('forwardMessage failed', { message: error.message, userId, messageId });
    throw new ApiError(500, 'Failed to forward message', 'MESSAGE_FORWARD_FAILED');
  }
}

async function deleteMessage(userId, messageId, scope = 'me') {
  try {
    const message = await loadMessageForMember(userId, messageId);

    if (scope === 'everyone') {
      if (String(message.senderId) !== String(userId)) {
        throw new ApiError(403, 'Only the sender can delete for everyone', 'DELETE_FORBIDDEN');
      }
      const ageMs = Date.now() - new Date(message.createdAt).getTime();
      if (ageMs > DELETE_EVERYONE_WINDOW_MS) {
        throw new ApiError(
          400,
          'Delete for everyone is only available within 1 hour',
          'DELETE_WINDOW_EXPIRED',
        );
      }

      message.deletedForEveryone = true;
      message.deletedAt = new Date();
      message.plaintextPreview = '';
      message.ciphertext = null;
      await message.save();

      const [hydrated] = await hydrateMessages([message], userId);
      const payload = {
        chatId: String(message.chatId),
        messageId: String(messageId),
        scope: 'everyone',
        message: hydrated,
      };
      emitToChat(message.chatId, SOCKET_EVENTS.MESSAGE_DELETED, payload);

      const members = await ChatMember.find({
        chatId: message.chatId,
        leftAt: null,
      }).select('userId');
      const io = getIo();
      if (io) {
        for (const member of members) {
          io.to(userRoom(String(member.userId))).emit(SOCKET_EVENTS.MESSAGE_DELETED, payload);
        }
      }

      logger.info('Message deleted for everyone', {
        messageId: String(messageId),
        userId: String(userId),
      });
      return { message: hydrated, scope: 'everyone' };
    }

    if (!(message.deletedForUserIds || []).some((id) => String(id) === String(userId))) {
      message.deletedForUserIds = [...(message.deletedForUserIds || []), userId];
      await message.save();
    }
    await StarredMessage.deleteOne({ userId, messageId });
    await MessageReaction.deleteOne({ messageId, userId });

    logger.info('Message deleted for me', {
      messageId: String(messageId),
      userId: String(userId),
    });
    return { messageId: String(messageId), scope: 'me', deleted: true };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('deleteMessage failed', { message: error.message, userId, messageId });
    throw new ApiError(500, 'Failed to delete message', 'MESSAGE_DELETE_FAILED');
  }
}

module.exports = {
  addReaction,
  removeReaction,
  starMessage,
  unstarMessage,
  listStarredMessages,
  forwardMessage,
  deleteMessage,
  ALLOWED_REACTION_EMOJIS,
};
