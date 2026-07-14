const mongoose = require('mongoose');
const Chat = require('../../models/Chat');
const ChatMember = require('../../models/ChatMember');
const User = require('../../models/User');
const Contact = require('../../models/Contact');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const { appendSyncEventSafe } = require('../sync/sync.service');
const { SYNC_ENTITY, SYNC_ACTION } = require('../sync/sync.constants');

const MAX_PINNED_CHATS = 3;

async function findActiveMembership(chatId, userId) {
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

async function resolvePeerForDirectChat(chat, viewerId) {
  const members = await ChatMember.find({
    chatId: chat._id,
    leftAt: null,
  }).select('userId');

  const peerMember = members.find((m) => String(m.userId) !== String(viewerId));
  if (!peerMember) return null;

  const peerUser = await User.findById(peerMember.userId);
  if (!peerUser) return null;

  const contact = await Contact.findOne({
    ownerId: viewerId,
    contactUserId: peerUser._id,
  }).select('localName');

  const publicUser = peerUser.toPublicJSON();
  return {
    ...publicUser,
    localName: contact?.localName || '',
    displayName: contact?.localName || publicUser.displayName || 'NovaChat user',
  };
}

function sortChatList(items) {
  return items.sort((a, b) => {
    const aPinned = a.membership?.pinnedAt ? new Date(a.membership.pinnedAt).getTime() : 0;
    const bPinned = b.membership?.pinnedAt ? new Date(b.membership.pinnedAt).getTime() : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;

    const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : new Date(a.createdAt).getTime();
    const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : new Date(b.createdAt).getTime();
    return bTime - aTime;
  });
}

async function buildChatListItem(membership, viewerId) {
  const chat =
    membership.chatId?.type !== undefined
      ? membership.chatId
      : await Chat.findById(membership.chatId);

  if (!chat) return null;

  const base = chat.toJSONBase();
  const membershipJson = membership.toMembershipJSON();

  let peer = null;
  let title = 'Chat';
  let avatarUrl = null;
  let avatarColor = '#16A34A';

  if (chat.type === 'direct') {
    peer = await resolvePeerForDirectChat(chat, viewerId);
    title = peer?.displayName || 'NovaChat user';
    avatarUrl = peer?.avatarUrl || null;
    avatarColor = peer?.avatarColor || '#16A34A';
  } else if (chat.group?.name) {
    title = chat.group.name;
    avatarUrl = chat.group.iconUrl || null;
  }

  return {
    ...base,
    title,
    avatarUrl,
    avatarColor,
    peer,
    membership: membershipJson,
    group: chat.type === 'group' ? {
      name: chat.group?.name || '',
      description: chat.group?.description || '',
      iconUrl: chat.group?.iconUrl || null,
      adminsOnlyMessaging: Boolean(chat.group?.adminsOnlyMessaging),
      adminsOnlyEditInfo: Boolean(chat.group?.adminsOnlyEditInfo),
      createdBy: chat.group?.createdBy ? chat.group.createdBy.toString() : null,
    } : null,
    myRole: chat.type === 'group' ? membership.role : null,
  };
}

async function listChats(userId, { filter = 'active' } = {}) {
  try {
    const membershipFilter = {
      userId,
      leftAt: null,
    };

    if (filter === 'archived') {
      membershipFilter.archivedAt = { $ne: null };
    } else {
      membershipFilter.archivedAt = null;
    }

    const memberships = await ChatMember.find(membershipFilter)
      .populate('chatId')
      .lean(false);

    const items = [];
    for (const membership of memberships) {
      const item = await buildChatListItem(membership, userId);
      if (item) items.push(item);
    }

    return { chats: sortChatList(items), filter };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('listChats failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to load chats', 'CHATS_LIST_FAILED');
  }
}

async function getChatById(userId, chatId) {
  try {
    if (!mongoose.isValidObjectId(chatId)) {
      throw new ApiError(400, 'Invalid chat id', 'INVALID_CHAT_ID');
    }

    const membership = await findActiveMembership(chatId, userId);
    await membership.populate('chatId');
    const item = await buildChatListItem(membership, userId);
    if (!item) {
      throw new ApiError(404, 'Chat not found', 'CHAT_NOT_FOUND');
    }
    return { chat: item };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('getChatById failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to load chat', 'CHAT_LOAD_FAILED');
  }
}

async function createDirectChat(userId, peerUserId) {
  try {
    if (String(userId) === String(peerUserId)) {
      throw new ApiError(400, 'Cannot start a chat with yourself', 'CANNOT_CHAT_SELF');
    }

    const peer = await User.findById(peerUserId);
    if (!peer) {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }

    const directKey = Chat.buildDirectKey(userId, peerUserId);
    let created = false;
    let chat = await Chat.findOne({ type: 'direct', directKey });

    if (!chat) {
      try {
        chat = await Chat.create({
          type: 'direct',
          directKey,
          lastMessageAt: new Date(),
        });
        created = true;
      } catch (error) {
        if (error?.code === 11000) {
          chat = await Chat.findOne({ type: 'direct', directKey });
        } else {
          throw error;
        }
      }
    }

    if (!chat) {
      throw new ApiError(500, 'Failed to create chat', 'CHAT_CREATE_FAILED');
    }

    async function ensureMembership(memberUserId) {
      let membership = await ChatMember.findOne({
        chatId: chat._id,
        userId: memberUserId,
      });

      if (!membership) {
        membership = await ChatMember.create({
          chatId: chat._id,
          userId: memberUserId,
          role: 'member',
          joinedAt: new Date(),
        });
        created = true;
        return membership;
      }

      if (membership.leftAt) {
        membership.leftAt = null;
        membership.joinedAt = new Date();
        if (String(memberUserId) === String(userId)) {
          membership.archivedAt = null;
        }
        await membership.save();
        created = true;
      }

      return membership;
    }

    await ensureMembership(userId);
    await ensureMembership(peerUserId);

    const membership = await findActiveMembership(chat._id, userId);
    await membership.populate('chatId');
    const item = await buildChatListItem(membership, userId);

    logger.info('Direct chat upserted', {
      chatId: String(chat._id),
      userId: String(userId),
      peerUserId: String(peerUserId),
      created,
    });

    return { chat: item, created };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.code === 11000) {
      const directKey = Chat.buildDirectKey(userId, peerUserId);
      const chat = await Chat.findOne({ type: 'direct', directKey });
      if (chat) {
        const membership = await findActiveMembership(chat._id, userId);
        await membership.populate('chatId');
        const item = await buildChatListItem(membership, userId);
        return { chat: item, created: false };
      }
    }
    logger.error('createDirectChat failed', {
      message: error.message,
      userId,
      peerUserId,
    });
    throw new ApiError(500, 'Failed to create chat', 'CHAT_CREATE_FAILED');
  }
}

async function pinChat(userId, chatId) {
  try {
    const membership = await findActiveMembership(chatId, userId);

    if (membership.pinnedAt) {
      await membership.populate('chatId');
      return { chat: await buildChatListItem(membership, userId) };
    }

    const pinnedCount = await ChatMember.countDocuments({
      userId,
      leftAt: null,
      pinnedAt: { $ne: null },
    });

    if (pinnedCount >= MAX_PINNED_CHATS) {
      throw new ApiError(
        400,
        `You can pin up to ${MAX_PINNED_CHATS} chats`,
        'PIN_LIMIT_REACHED',
      );
    }

    membership.pinnedAt = new Date();
    membership.archivedAt = null;
    await membership.save();
    await membership.populate('chatId');

    await appendSyncEventSafe(userId, {
      entityType: SYNC_ENTITY.CHAT,
      entityId: chatId,
      action: SYNC_ACTION.CHAT_PIN,
      payload: {
        chatId: String(chatId),
        pinnedAt: membership.pinnedAt,
        archivedAt: null,
      },
    });

    logger.info('Chat pinned', { userId: String(userId), chatId: String(chatId) });
    return { chat: await buildChatListItem(membership, userId) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('pinChat failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to pin chat', 'CHAT_PIN_FAILED');
  }
}

async function unpinChat(userId, chatId) {
  try {
    const membership = await findActiveMembership(chatId, userId);
    membership.pinnedAt = null;
    await membership.save();
    await membership.populate('chatId');

    await appendSyncEventSafe(userId, {
      entityType: SYNC_ENTITY.CHAT,
      entityId: chatId,
      action: SYNC_ACTION.CHAT_UNPIN,
      payload: {
        chatId: String(chatId),
        pinnedAt: null,
      },
    });

    logger.info('Chat unpinned', { userId: String(userId), chatId: String(chatId) });
    return { chat: await buildChatListItem(membership, userId) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('unpinChat failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to unpin chat', 'CHAT_UNPIN_FAILED');
  }
}

async function archiveChat(userId, chatId) {
  try {
    const membership = await findActiveMembership(chatId, userId);
    membership.archivedAt = new Date();
    membership.pinnedAt = null;
    await membership.save();
    await membership.populate('chatId');

    await appendSyncEventSafe(userId, {
      entityType: SYNC_ENTITY.CHAT,
      entityId: chatId,
      action: SYNC_ACTION.CHAT_ARCHIVE,
      payload: {
        chatId: String(chatId),
        archivedAt: membership.archivedAt,
        pinnedAt: null,
      },
    });

    logger.info('Chat archived', { userId: String(userId), chatId: String(chatId) });
    return { chat: await buildChatListItem(membership, userId) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('archiveChat failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to archive chat', 'CHAT_ARCHIVE_FAILED');
  }
}

async function unarchiveChat(userId, chatId) {
  try {
    const membership = await findActiveMembership(chatId, userId);
    membership.archivedAt = null;
    await membership.save();
    await membership.populate('chatId');

    await appendSyncEventSafe(userId, {
      entityType: SYNC_ENTITY.CHAT,
      entityId: chatId,
      action: SYNC_ACTION.CHAT_UNARCHIVE,
      payload: {
        chatId: String(chatId),
        archivedAt: null,
      },
    });

    logger.info('Chat unarchived', { userId: String(userId), chatId: String(chatId) });
    return { chat: await buildChatListItem(membership, userId) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('unarchiveChat failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to unarchive chat', 'CHAT_UNARCHIVE_FAILED');
  }
}

async function muteChat(userId, chatId, { mutedUntil, durationHours } = {}) {
  try {
    const membership = await findActiveMembership(chatId, userId);

    let nextMutedUntil = null;
    if (mutedUntil !== undefined) {
      nextMutedUntil = mutedUntil ? new Date(mutedUntil) : null;
    } else if (durationHours) {
      nextMutedUntil = new Date(Date.now() + durationHours * 60 * 60 * 1000);
    } else {
      nextMutedUntil = new Date(Date.now() + 8 * 60 * 60 * 1000);
    }

    membership.mutedUntil = nextMutedUntil;
    await membership.save();
    await membership.populate('chatId');

    await appendSyncEventSafe(userId, {
      entityType: SYNC_ENTITY.CHAT,
      entityId: chatId,
      action: SYNC_ACTION.CHAT_MUTE,
      payload: {
        chatId: String(chatId),
        mutedUntil: nextMutedUntil,
      },
    });

    logger.info('Chat mute updated', {
      userId: String(userId),
      chatId: String(chatId),
      mutedUntil: nextMutedUntil,
    });
    return { chat: await buildChatListItem(membership, userId) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('muteChat failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to mute chat', 'CHAT_MUTE_FAILED');
  }
}

async function unmuteChat(userId, chatId) {
  try {
    const membership = await findActiveMembership(chatId, userId);
    membership.mutedUntil = null;
    await membership.save();
    await membership.populate('chatId');

    await appendSyncEventSafe(userId, {
      entityType: SYNC_ENTITY.CHAT,
      entityId: chatId,
      action: SYNC_ACTION.CHAT_UNMUTE,
      payload: {
        chatId: String(chatId),
        mutedUntil: null,
      },
    });

    logger.info('Chat unmuted', { userId: String(userId), chatId: String(chatId) });
    return { chat: await buildChatListItem(membership, userId) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('unmuteChat failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to unmute chat', 'CHAT_UNMUTE_FAILED');
  }
}

module.exports = {
  listChats,
  getChatById,
  createDirectChat,
  pinChat,
  unpinChat,
  archiveChat,
  unarchiveChat,
  muteChat,
  unmuteChat,
  buildChatListItem,
  sortChatList,
  MAX_PINNED_CHATS,
};
