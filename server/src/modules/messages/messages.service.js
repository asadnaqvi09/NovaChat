const mongoose = require('mongoose');
const Message = require('../../models/Message');
const MessageStatus = require('../../models/MessageStatus');
const MessageReaction = require('../../models/MessageReaction');
const StarredMessage = require('../../models/StarredMessage');
const Chat = require('../../models/Chat');
const ChatMember = require('../../models/ChatMember');
const User = require('../../models/User');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const config = require('../../config');
const { getIo } = require('../../sockets/io');
const { chatRoom, userRoom } = require('../../sockets/rooms');
const SOCKET_EVENTS = require('../../sockets/events');
const mediaService = require('../media/media.service');

const DEFAULT_PAGE_LIMIT = 40;
const MAX_PAGE_LIMIT = 100;

async function assertActiveMembership(chatId, userId) {
  if (!mongoose.isValidObjectId(chatId)) {
    throw new ApiError(400, 'Invalid chat id', 'INVALID_CHAT_ID');
  }

  const membership = await ChatMember.findOne({
    chatId,
    userId,
    leftAt: null,
  });

  if (!membership) {
    throw new ApiError(404, 'Chat not found', 'CHAT_NOT_FOUND');
  }

  return membership;
}

function buildPreview(type, text) {
  if (type === 'text') {
    return String(text || '').trim().slice(0, 200);
  }
  if (type === 'system') {
    return String(text || '').trim().slice(0, 200);
  }
  if (type === 'image') return '📷 Photo';
  if (type === 'voice') return '🎤 Voice message';
  if (type === 'video') return '🎥 Video';
  if (type === 'doc') return '📄 Document';
  return 'Message';
}

async function assertCanSendInChat(chat, userId) {
  if (chat.type !== 'group') return;
  if (!chat.group?.adminsOnlyMessaging) return;

  const membership = await ChatMember.findOne({
    chatId: chat._id,
    userId,
    leftAt: null,
  }).select('role');

  if (!membership || membership.role !== 'admin') {
    throw new ApiError(
      403,
      'Only admins can send messages in this group',
      'ADMINS_ONLY_MESSAGING',
    );
  }
}

function aggregateReactions(reactionDocs, viewerId) {
  const byEmoji = new Map();
  for (const reaction of reactionDocs) {
    const emoji = reaction.emoji;
    if (!byEmoji.has(emoji)) {
      byEmoji.set(emoji, { emoji, count: 0, reactedByMe: false });
    }
    const entry = byEmoji.get(emoji);
    entry.count += 1;
    if (String(reaction.userId) === String(viewerId)) {
      entry.reactedByMe = true;
    }
  }
  return [...byEmoji.values()];
}

async function resolveAggregateStatus(messageId, senderId) {
  const statuses = await MessageStatus.find({
    messageId,
    userId: { $ne: senderId },
  }).select('state');

  if (!statuses.length) return 'sent';

  const ranks = statuses.map((s) => MessageStatus.stateRank(s.state));
  const minRank = Math.min(...ranks);
  if (minRank >= 3) return 'seen';
  if (minRank >= 2) return 'delivered';
  return 'sent';
}

async function hydrateMessages(messages, viewerId) {
  if (!messages.length) return [];

  const ids = messages.map((m) => m._id);
  const replyIds = [
    ...new Set(
      messages
        .map((m) => m.replyToMessageId)
        .filter(Boolean)
        .map((id) => id.toString()),
    ),
  ];

  const [statuses, reactions, stars, replyMessages] = await Promise.all([
    MessageStatus.find({ messageId: { $in: ids }, userId: viewerId }),
    MessageReaction.find({ messageId: { $in: ids } }),
    StarredMessage.find({ messageId: { $in: ids }, userId: viewerId }),
    replyIds.length ? Message.find({ _id: { $in: replyIds } }) : Promise.resolve([]),
  ]);

  const senderIds = [...new Set(replyMessages.map((m) => m.senderId.toString()))];
  const users = senderIds.length
    ? await User.find({ _id: { $in: senderIds } }).select('displayName')
    : [];
  const userNameById = new Map(users.map((u) => [u._id.toString(), u.displayName || 'User']));

  const statusByMessage = new Map(
    statuses.map((s) => [s.messageId.toString(), s.state]),
  );
  const starredSet = new Set(stars.map((s) => s.messageId.toString()));
  const reactionsByMessage = new Map();
  for (const reaction of reactions) {
    const key = reaction.messageId.toString();
    if (!reactionsByMessage.has(key)) reactionsByMessage.set(key, []);
    reactionsByMessage.get(key).push(reaction);
  }
  const replyById = new Map(
    replyMessages.map((m) => {
      const deleted = Boolean(m.deletedForEveryone);
      return [
        m._id.toString(),
        {
          id: m._id.toString(),
          senderId: m.senderId.toString(),
          senderName: userNameById.get(m.senderId.toString()) || 'User',
          text: deleted ? 'This message was deleted' : m.plaintextPreview || '',
          type: m.type,
          deletedForEveryone: deleted,
        },
      ];
    }),
  );

  const result = [];
  for (const message of messages) {
    const isMine = String(message.senderId) === String(viewerId);
    let status = statusByMessage.get(message._id.toString()) || 'sent';
    if (isMine) {
      status = await resolveAggregateStatus(message._id, message.senderId);
    }
    const msgId = message._id.toString();
    result.push(
      message.toMessageJSON({
        statusForViewer: status,
        replyTo: message.replyToMessageId
          ? replyById.get(message.replyToMessageId.toString()) || null
          : null,
        reactions: aggregateReactions(reactionsByMessage.get(msgId) || [], viewerId),
        isStarred: starredSet.has(msgId),
      }),
    );
  }
  return result;
}

async function emitMessageNew(messagePayload, chatId, senderId) {
  const io = getIo();
  if (!io) return;

  const payload = { message: messagePayload };
  io.to(chatRoom(chatId)).emit(SOCKET_EVENTS.MESSAGE_NEW, payload);

  const members = await ChatMember.find({
    chatId,
    leftAt: null,
  }).select('userId');

  const seenUsers = new Set();
  for (const member of members) {
    const id = String(member.userId);
    if (seenUsers.has(id)) continue;
    seenUsers.add(id);
    io.to(userRoom(id)).emit(SOCKET_EVENTS.MESSAGE_NEW, payload);
  }

  if (!seenUsers.has(String(senderId))) {
    io.to(userRoom(String(senderId))).emit(SOCKET_EVENTS.MESSAGE_NEW, payload);
  }

  try {
    const notificationsService = require('../notifications/notifications.service');
    notificationsService
      .notifyNewMessage({
        chatId,
        senderId,
        message: messagePayload,
      })
      .catch((error) => {
        logger.warn('notifyNewMessage enqueue failed', {
          message: error.message,
          chatId: String(chatId),
        });
      });
  } catch (error) {
    logger.warn('notifyNewMessage hook failed', { message: error.message });
  }
}

function emitMessageStatus({ chatId, messageId, userId, state, statusForSender }) {
  const io = getIo();
  if (!io) return;

  const payload = {
    chatId: String(chatId),
    messageId: String(messageId),
    userId: String(userId),
    state,
    status: statusForSender || state,
  };

  io.to(chatRoom(chatId)).emit(SOCKET_EVENTS.MESSAGE_STATUS, payload);
}

async function listMessages(userId, chatId, { before = null, limit = DEFAULT_PAGE_LIMIT } = {}) {
  try {
    await assertActiveMembership(chatId, userId);

    const pageLimit = Math.min(Math.max(Number(limit) || DEFAULT_PAGE_LIMIT, 1), MAX_PAGE_LIMIT);
    const filter = {
      chatId,
      deletedForUserIds: { $ne: userId },
    };

    if (before) {
      if (!mongoose.isValidObjectId(before)) {
        throw new ApiError(400, 'Invalid before cursor', 'INVALID_CURSOR');
      }
      const cursorMessage = await Message.findById(before).select('createdAt');
      if (cursorMessage) {
        filter.createdAt = { $lt: cursorMessage.createdAt };
      }
    }

    const messages = await Message.find(filter)
      .sort({ createdAt: -1 })
      .limit(pageLimit)
      .lean(false);

    const hydrated = await hydrateMessages(messages, userId);
    return {
      messages: hydrated.reverse(),
      nextBefore: messages.length === pageLimit ? messages[messages.length - 1]._id.toString() : null,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('listMessages failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to load messages', 'MESSAGES_LIST_FAILED');
  }
}

async function sendMessage(userId, chatId, payload) {
  try {
    await assertActiveMembership(chatId, userId);

    const chat = await Chat.findById(chatId);
    if (!chat) {
      throw new ApiError(404, 'Chat not found', 'CHAT_NOT_FOUND');
    }

    const type = payload.type || 'text';
    if (type === 'system') {
      throw new ApiError(400, 'Cannot send system messages', 'INVALID_MESSAGE_TYPE');
    }

    await assertCanSendInChat(chat, userId);

    const e2eEnabled = Boolean(config.e2e?.enabled);
    const plaintextDev = Boolean(config.e2e?.plaintextDev);
    const text = String(payload.text || '').trim();
    const ciphertext =
      payload.ciphertext != null && String(payload.ciphertext).trim()
        ? String(payload.ciphertext).trim()
        : null;

    if (e2eEnabled && type === 'text' && !ciphertext) {
      throw new ApiError(400, 'ciphertext is required when E2E is enabled', 'CIPHERTEXT_REQUIRED');
    }

    if (type === 'text' && !text && !(e2eEnabled && ciphertext)) {
      throw new ApiError(400, 'Message text is required', 'EMPTY_MESSAGE');
    }

    const clientMessageId = String(payload.clientMessageId || '').trim();
    if (!clientMessageId) {
      throw new ApiError(400, 'clientMessageId is required', 'MISSING_CLIENT_MESSAGE_ID');
    }

    const existing = await Message.findOne({
      chatId,
      senderId: userId,
      clientMessageId,
    });

    if (existing) {
      const [hydrated] = await hydrateMessages([existing], userId);
      return { message: hydrated, created: false };
    }

    let mediaAttachment = null;
    let mediaMetadata = { ...(payload.metadata || {}) };
    if (type === 'image' || type === 'voice') {
      const mediaId = mediaMetadata.mediaAttachmentId;
      if (!mediaId) {
        throw new ApiError(
          400,
          'mediaAttachmentId is required for media messages',
          'MISSING_MEDIA_ATTACHMENT',
        );
      }
      mediaAttachment = await mediaService.claimMediaForSend({
        mediaId,
        chatId,
        userId,
        expectedType: type,
      });
      mediaMetadata = {
        ...mediaMetadata,
        ...(await mediaService.buildMediaMetadataFromAttachment(mediaAttachment)),
      };
    }

    let replyToMessageId = payload.replyToMessageId || null;
    if (replyToMessageId) {
      const replyTarget = await Message.findById(replyToMessageId);
      if (
        !replyTarget ||
        String(replyTarget.chatId) !== String(chatId) ||
        replyTarget.deletedForEveryone ||
        (replyTarget.deletedForUserIds || []).some((id) => String(id) === String(userId))
      ) {
        throw new ApiError(400, 'Reply target message not found', 'INVALID_REPLY_TARGET');
      }
    }

    let storedPlaintext = '';
    if (type === 'system') {
      storedPlaintext = text.slice(0, 2000);
    } else if (e2eEnabled && !plaintextDev) {
      storedPlaintext = type === 'text' ? '' : buildPreview(type, text);
    } else if (type === 'text') {
      storedPlaintext = text.slice(0, 2000);
    } else {
      storedPlaintext = buildPreview(type, text);
    }

    let preview =
      e2eEnabled && !plaintextDev && type === 'text'
        ? '🔒 Encrypted message'
        : buildPreview(type, text || storedPlaintext);
    if (chat.type === 'group') {
      const sender = await User.findById(userId).select('displayName');
      const senderFirst = String(sender?.displayName || 'User')
        .trim()
        .split(/\s+/)[0] || 'User';
      preview = `${senderFirst}: ${preview}`.slice(0, 200);
    }

    const message = await Message.create({
      chatId,
      senderId: userId,
      clientMessageId,
      type,
      plaintextPreview: storedPlaintext,
      ciphertext,
      metadata: mediaMetadata,
      replyToMessageId,
      forwardedFromMessageId: payload.forwardedFromMessageId || null,
    });

    if (mediaAttachment) {
      await mediaService.attachMediaToMessage({
        attachment: mediaAttachment,
        messageId: message._id,
        chatId,
      });
    }

    const members = await ChatMember.find({
      chatId,
      leftAt: null,
    }).select('userId');

    const statusDocs = members.map((member) => ({
      messageId: message._id,
      userId: member.userId,
      state: String(member.userId) === String(userId) ? 'seen' : 'sent',
    }));
    await MessageStatus.insertMany(statusDocs, { ordered: false }).catch((err) => {
      if (err?.code !== 11000) throw err;
    });

    chat.lastMessageAt = message.createdAt;
    chat.lastMessagePreview = preview;
    chat.lastMessageSenderId = userId;
    await chat.save();

    await ChatMember.updateMany(
      {
        chatId,
        leftAt: null,
        userId: { $ne: userId },
        archivedAt: { $ne: null },
      },
      { $set: { archivedAt: null } },
    );

    await ChatMember.updateMany(
      {
        chatId,
        leftAt: null,
        userId: { $ne: userId },
      },
      { $inc: { unreadCount: 1 } },
    );

    const [hydrated] = await hydrateMessages([message], userId);
    await emitMessageNew(hydrated, chatId, userId);

    logger.info('Message sent', {
      messageId: message._id.toString(),
      chatId: String(chatId),
      senderId: String(userId),
      clientMessageId,
    });

    return { message: hydrated, created: true };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.code === 11000) {
      const existing = await Message.findOne({
        chatId,
        senderId: userId,
        clientMessageId: payload.clientMessageId,
      });
      if (existing) {
        const [hydrated] = await hydrateMessages([existing], userId);
        return { message: hydrated, created: false };
      }
    }
    logger.error('sendMessage failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to send message', 'MESSAGE_SEND_FAILED');
  }
}

async function markMessagesDelivered(userId, { chatId, messageIds }) {
  try {
    await assertActiveMembership(chatId, userId);

    const ids = (messageIds || []).filter((id) => mongoose.isValidObjectId(id));
    if (!ids.length) {
      return { updated: 0 };
    }

    const messages = await Message.find({
      _id: { $in: ids },
      chatId,
      senderId: { $ne: userId },
      deletedAt: null,
    }).select('_id senderId');

    let updated = 0;
    for (const message of messages) {
      const status = await MessageStatus.findOne({
        messageId: message._id,
        userId,
      });
      if (!status) continue;
      if (MessageStatus.stateRank(status.state) >= MessageStatus.stateRank('delivered')) {
        continue;
      }
      status.state = 'delivered';
      await status.save();
      updated += 1;

      const aggregate = await resolveAggregateStatus(message._id, message.senderId);
      emitMessageStatus({
        chatId,
        messageId: message._id,
        userId,
        state: 'delivered',
        statusForSender: aggregate,
      });
      getIo()
        ?.to(userRoom(String(message.senderId)))
        .emit(SOCKET_EVENTS.MESSAGE_STATUS, {
          chatId: String(chatId),
          messageId: message._id.toString(),
          userId: String(userId),
          state: 'delivered',
          status: aggregate,
        });
    }

    return { updated };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('markMessagesDelivered failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to mark delivered', 'MESSAGE_DELIVERED_FAILED');
  }
}

async function markChatSeen(userId, { chatId, upToMessageId = null }) {
  try {
    const membership = await assertActiveMembership(chatId, userId);

    const filter = {
      chatId,
      senderId: { $ne: userId },
      deletedAt: null,
    };

    if (upToMessageId) {
      if (!mongoose.isValidObjectId(upToMessageId)) {
        throw new ApiError(400, 'Invalid message id', 'INVALID_MESSAGE_ID');
      }
      const cursor = await Message.findById(upToMessageId).select('createdAt chatId');
      if (!cursor || String(cursor.chatId) !== String(chatId)) {
        throw new ApiError(404, 'Message not found', 'MESSAGE_NOT_FOUND');
      }
      filter.createdAt = { $lte: cursor.createdAt };
    }

    const messages = await Message.find(filter).select('_id senderId');
    let updated = 0;

    for (const message of messages) {
      const status = await MessageStatus.findOne({
        messageId: message._id,
        userId,
      });
      if (!status) continue;
      if (status.state === 'seen') continue;
      status.state = 'seen';
      await status.save();
      updated += 1;

      const aggregate = await resolveAggregateStatus(message._id, message.senderId);
      emitMessageStatus({
        chatId,
        messageId: message._id,
        userId,
        state: 'seen',
        statusForSender: aggregate,
      });
      getIo()
        ?.to(userRoom(String(message.senderId)))
        .emit(SOCKET_EVENTS.MESSAGE_STATUS, {
          chatId: String(chatId),
          messageId: message._id.toString(),
          userId: String(userId),
          state: 'seen',
          status: aggregate,
        });
    }

    membership.unreadCount = 0;
    if (upToMessageId) {
      membership.lastReadMessageId = upToMessageId;
    } else if (messages.length) {
      membership.lastReadMessageId = messages[messages.length - 1]._id;
    }
    await membership.save();

    return { updated };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('markChatSeen failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to mark seen', 'MESSAGE_SEEN_FAILED');
  }
}

async function joinUserChatRooms(socket) {
  try {
    const memberships = await ChatMember.find({
      userId: socket.data.userId,
      leftAt: null,
    }).select('chatId');

    for (const membership of memberships) {
      socket.join(chatRoom(membership.chatId));
    }
  } catch (error) {
    logger.error('joinUserChatRooms failed', {
      message: error.message,
      userId: socket.data?.userId,
    });
  }
}

module.exports = {
  listMessages,
  sendMessage,
  markMessagesDelivered,
  markChatSeen,
  joinUserChatRooms,
  assertActiveMembership,
  hydrateMessages,
  emitMessageNew,
  assertCanSendInChat,
};
