const crypto = require('crypto');
const mongoose = require('mongoose');
const Chat = require('../../models/Chat');
const ChatMember = require('../../models/ChatMember');
const User = require('../../models/User');
const Message = require('../../models/Message');
const MessageStatus = require('../../models/MessageStatus');
const GroupInviteLink = require('../../models/GroupInviteLink');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const {
  createSignedGroupIconUpload,
  isCloudinaryConfigured,
} = require('../../config/cloudinary');
const { getIo } = require('../../sockets/io');
const { chatRoom, userRoom } = require('../../sockets/rooms');
const SOCKET_EVENTS = require('../../sockets/events');
const messagesService = require('../messages/messages.service');

const MAX_GROUP_MEMBERS = 50;

function serializeGroup(chat) {
  const g = chat.group || {};
  return {
    name: g.name || '',
    description: g.description || '',
    iconMediaKey: g.iconMediaKey || null,
    iconUrl: g.iconUrl || null,
    adminsOnlyMessaging: Boolean(g.adminsOnlyMessaging),
    adminsOnlyEditInfo: Boolean(g.adminsOnlyEditInfo),
    createdBy: g.createdBy ? g.createdBy.toString() : null,
  };
}

async function loadActiveGroupChat(chatId) {
  if (!mongoose.isValidObjectId(chatId)) {
    throw new ApiError(400, 'Invalid chat id', 'INVALID_CHAT_ID');
  }
  const chat = await Chat.findById(chatId);
  if (!chat || chat.type !== 'group') {
    throw new ApiError(404, 'Group not found', 'GROUP_NOT_FOUND');
  }
  return chat;
}

async function requireActiveMembership(chatId, userId) {
  const membership = await ChatMember.findOne({
    chatId,
    userId,
    leftAt: null,
  });
  if (!membership) {
    throw new ApiError(404, 'Group not found', 'GROUP_NOT_FOUND');
  }
  return membership;
}

async function requireAdmin(chatId, userId) {
  const membership = await requireActiveMembership(chatId, userId);
  if (membership.role !== 'admin') {
    throw new ApiError(403, 'Only admins can perform this action', 'ADMIN_REQUIRED');
  }
  return membership;
}

async function countActiveAdmins(chatId) {
  return ChatMember.countDocuments({
    chatId,
    leftAt: null,
    role: 'admin',
  });
}

async function upsertMembership(chatId, userId, { role = 'member' } = {}) {
  let membership = await ChatMember.findOne({ chatId, userId });
  if (membership) {
    if (membership.leftAt) {
      membership.leftAt = null;
      membership.joinedAt = new Date();
      membership.role = role;
      membership.unreadCount = 0;
      await membership.save();
    }
    return { membership, created: false, rejoined: Boolean(membership) };
  }

  membership = await ChatMember.create({
    chatId,
    userId,
    role,
    joinedAt: new Date(),
  });
  return { membership, created: true, rejoined: false };
}

async function joinSocketsToChat(userIds, chatId) {
  const io = getIo();
  if (!io) return;
  const ids = [...new Set((userIds || []).map((id) => String(id)))];
  for (const id of ids) {
    try {
      const sockets = await io.in(userRoom(id)).fetchSockets();
      for (const socket of sockets) {
        socket.join(chatRoom(chatId));
      }
    } catch (error) {
      logger.warn('joinSocketsToChat failed', {
        message: error.message,
        userId: id,
        chatId: String(chatId),
      });
    }
  }
}

async function leaveSocketsFromChat(userIds, chatId) {
  const io = getIo();
  if (!io) return;
  const ids = [...new Set((userIds || []).map((id) => String(id)))];
  for (const id of ids) {
    try {
      const sockets = await io.in(userRoom(id)).fetchSockets();
      for (const socket of sockets) {
        socket.leave(chatRoom(chatId));
      }
    } catch (error) {
      logger.warn('leaveSocketsFromChat failed', {
        message: error.message,
        userId: id,
        chatId: String(chatId),
      });
    }
  }
}

function emitGroupMemberAdded(chatId, members) {
  const io = getIo();
  if (!io) return;
  const payload = {
    chatId: String(chatId),
    members,
  };
  io.to(chatRoom(chatId)).emit(SOCKET_EVENTS.GROUP_MEMBER_ADDED, payload);
  for (const member of members) {
    io.to(userRoom(String(member.userId))).emit(SOCKET_EVENTS.GROUP_MEMBER_ADDED, payload);
  }
}

function emitGroupMemberRemoved(chatId, userId, reason) {
  const io = getIo();
  if (!io) return;
  const payload = {
    chatId: String(chatId),
    userId: String(userId),
    reason,
  };
  io.to(chatRoom(chatId)).emit(SOCKET_EVENTS.GROUP_MEMBER_REMOVED, payload);
  io.to(userRoom(String(userId))).emit(SOCKET_EVENTS.GROUP_MEMBER_REMOVED, payload);
}

function emitGroupUpdated(chatId, group) {
  const io = getIo();
  if (!io) return;
  const payload = {
    chatId: String(chatId),
    group,
  };
  io.to(chatRoom(chatId)).emit(SOCKET_EVENTS.GROUP_UPDATED, payload);
}

async function createSystemMessage({
  chatId,
  actorId,
  plaintextPreview,
  systemKind,
  targetId = null,
}) {
  const clientMessageId = `sys_${systemKind}_${crypto.randomUUID()}`;
  const message = await Message.create({
    chatId,
    senderId: actorId,
    clientMessageId,
    type: 'system',
    plaintextPreview: String(plaintextPreview || '').slice(0, 200),
    metadata: {
      systemKind,
      actorId: String(actorId),
      targetId: targetId ? String(targetId) : null,
    },
  });

  const members = await ChatMember.find({ chatId, leftAt: null }).select('userId');
  const statusDocs = members.map((member) => ({
    messageId: message._id,
    userId: member.userId,
    state: 'seen',
  }));
  await MessageStatus.insertMany(statusDocs, { ordered: false }).catch((err) => {
    if (err?.code !== 11000) throw err;
  });

  await Chat.findByIdAndUpdate(chatId, {
    lastMessageAt: message.createdAt,
    lastMessagePreview: message.plaintextPreview,
    lastMessageSenderId: actorId,
  });

  const [hydrated] = await messagesService.hydrateMessages([message], actorId);
  await messagesService.emitMessageNew(hydrated, chatId, actorId);
  return hydrated;
}

async function resolveDisplayName(userId) {
  const user = await User.findById(userId).select('displayName');
  return user?.displayName || 'User';
}

async function buildMembersPayload(chatId) {
  const memberships = await ChatMember.find({ chatId, leftAt: null })
    .sort({ role: 1, joinedAt: 1 })
    .lean(false);

  const userIds = memberships.map((m) => m.userId);
  const users = await User.find({ _id: { $in: userIds } });
  const userById = new Map(users.map((u) => [u._id.toString(), u]));

  return memberships.map((m) => {
    const user = userById.get(m.userId.toString());
    return {
      userId: m.userId.toString(),
      role: m.role,
      joinedAt: m.joinedAt,
      user: user ? user.toPublicJSON() : null,
    };
  });
}

async function buildGroupResponse(chat, viewerId) {
  const membership = await requireActiveMembership(chat._id, viewerId);
  const members = await buildMembersPayload(chat._id);
  return {
    chat: {
      id: chat._id.toString(),
      type: 'group',
      title: chat.group?.name || 'Group',
      avatarUrl: chat.group?.iconUrl || null,
      avatarColor: '#16A34A',
      lastMessageAt: chat.lastMessageAt,
      lastMessagePreview: chat.lastMessagePreview || '',
      lastMessageSenderId: chat.lastMessageSenderId
        ? chat.lastMessageSenderId.toString()
        : null,
      createdAt: chat.createdAt,
      updatedAt: chat.updatedAt,
      group: serializeGroup(chat),
      membership: membership.toMembershipJSON(),
    },
    members,
    myRole: membership.role,
    settings: {
      adminsOnlyMessaging: Boolean(chat.group?.adminsOnlyMessaging),
      adminsOnlyEditInfo: Boolean(chat.group?.adminsOnlyEditInfo),
    },
    memberCount: members.length,
  };
}

async function createGroup(userId, { name, description = '', memberIds = [] }) {
  try {
    const uniqueMemberIds = [
      ...new Set(
        (memberIds || [])
          .map((id) => String(id))
          .filter((id) => id !== String(userId)),
      ),
    ];

    if (uniqueMemberIds.length < 1) {
      throw new ApiError(
        400,
        'Add at least one other member to create a group',
        'GROUP_MEMBERS_REQUIRED',
      );
    }

    if (uniqueMemberIds.length + 1 > MAX_GROUP_MEMBERS) {
      throw new ApiError(
        400,
        `Groups support up to ${MAX_GROUP_MEMBERS} members`,
        'GROUP_TOO_LARGE',
      );
    }

    const users = await User.find({ _id: { $in: uniqueMemberIds } }).select('_id');
    if (users.length !== uniqueMemberIds.length) {
      throw new ApiError(400, 'One or more members were not found', 'INVALID_MEMBERS');
    }

    const chat = await Chat.create({
      type: 'group',
      group: {
        name: String(name).trim(),
        description: String(description || '').trim(),
        iconMediaKey: null,
        iconUrl: null,
        adminsOnlyMessaging: false,
        adminsOnlyEditInfo: false,
        createdBy: userId,
      },
    });

    await ChatMember.create({
      chatId: chat._id,
      userId,
      role: 'admin',
      joinedAt: new Date(),
    });

    for (const memberId of uniqueMemberIds) {
      await upsertMembership(chat._id, memberId, { role: 'member' });
    }

    const actorName = await resolveDisplayName(userId);
    await createSystemMessage({
      chatId: chat._id,
      actorId: userId,
      plaintextPreview: `${actorName} created this group`,
      systemKind: 'group_created',
    });

    const members = await buildMembersPayload(chat._id);
    await joinSocketsToChat([userId, ...uniqueMemberIds], chat._id);
    emitGroupMemberAdded(
      chat._id,
      members.map((m) => ({
        userId: m.userId,
        role: m.role,
        joinedAt: m.joinedAt,
        user: m.user,
      })),
    );
    emitGroupUpdated(chat._id, serializeGroup(chat));

    logger.info('Group created', {
      chatId: chat._id.toString(),
      createdBy: String(userId),
      memberCount: members.length,
    });

    const refreshed = await Chat.findById(chat._id);
    return buildGroupResponse(refreshed, userId);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('createGroup failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to create group', 'GROUP_CREATE_FAILED');
  }
}

async function getGroup(userId, chatId) {
  try {
    const chat = await loadActiveGroupChat(chatId);
    await requireActiveMembership(chatId, userId);
    return buildGroupResponse(chat, userId);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('getGroup failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to load group', 'GROUP_LOAD_FAILED');
  }
}

async function patchGroup(userId, chatId, body) {
  try {
    const chat = await loadActiveGroupChat(chatId);
    await requireAdmin(chatId, userId);

    const actorName = await resolveDisplayName(userId);
    const prevAdminsOnly = Boolean(chat.group?.adminsOnlyMessaging);
    const prevName = chat.group?.name || '';

    if (body.name !== undefined) {
      chat.group.name = String(body.name).trim();
    }
    if (body.description !== undefined) {
      chat.group.description = String(body.description).trim();
    }
    if (body.adminsOnlyMessaging !== undefined) {
      chat.group.adminsOnlyMessaging = Boolean(body.adminsOnlyMessaging);
    }
    if (body.adminsOnlyEditInfo !== undefined) {
      chat.group.adminsOnlyEditInfo = Boolean(body.adminsOnlyEditInfo);
    }

    await chat.save();

    if (body.name !== undefined && chat.group.name !== prevName) {
      await createSystemMessage({
        chatId,
        actorId: userId,
        plaintextPreview: `${actorName} changed the group name to "${chat.group.name}"`,
        systemKind: 'group_renamed',
      });
    }

    if (
      body.adminsOnlyMessaging !== undefined &&
      Boolean(body.adminsOnlyMessaging) !== prevAdminsOnly
    ) {
      await createSystemMessage({
        chatId,
        actorId: userId,
        plaintextPreview: body.adminsOnlyMessaging
          ? 'Only admins can send messages'
          : 'Everyone can send messages',
        systemKind: 'admins_only_messaging',
      });
    }

    const group = serializeGroup(chat);
    emitGroupUpdated(chatId, group);

    logger.info('Group patched', { chatId: String(chatId), userId: String(userId) });
    return buildGroupResponse(chat, userId);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('patchGroup failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to update group', 'GROUP_UPDATE_FAILED');
  }
}

async function addMembers(userId, chatId, userIds) {
  try {
    const chat = await loadActiveGroupChat(chatId);
    await requireAdmin(chatId, userId);

    const uniqueIds = [
      ...new Set(
        (userIds || [])
          .map((id) => String(id))
          .filter((id) => id !== String(userId)),
      ),
    ];

    if (!uniqueIds.length) {
      throw new ApiError(400, 'No members to add', 'EMPTY_MEMBERS');
    }

    const currentCount = await ChatMember.countDocuments({
      chatId,
      leftAt: null,
    });
    if (currentCount + uniqueIds.length > MAX_GROUP_MEMBERS) {
      throw new ApiError(
        400,
        `Groups support up to ${MAX_GROUP_MEMBERS} members`,
        'GROUP_TOO_LARGE',
      );
    }

    const users = await User.find({ _id: { $in: uniqueIds } });
    if (users.length !== uniqueIds.length) {
      throw new ApiError(400, 'One or more members were not found', 'INVALID_MEMBERS');
    }

    const actorName = await resolveDisplayName(userId);
    const added = [];

    for (const targetId of uniqueIds) {
      const existing = await ChatMember.findOne({ chatId, userId: targetId });
      if (existing && !existing.leftAt) continue;

      const { membership } = await upsertMembership(chatId, targetId, {
        role: 'member',
      });
      const targetUser = users.find((u) => u._id.toString() === targetId);
      const targetName = targetUser?.displayName || 'User';

      await createSystemMessage({
        chatId,
        actorId: userId,
        plaintextPreview: `${actorName} added ${targetName}`,
        systemKind: 'member_added',
        targetId,
      });

      added.push({
        userId: targetId,
        role: membership.role,
        joinedAt: membership.joinedAt,
        user: targetUser ? targetUser.toPublicJSON() : null,
      });
    }

    if (added.length) {
      await joinSocketsToChat(
        added.map((m) => m.userId),
        chatId,
      );
      emitGroupMemberAdded(chatId, added);
      emitGroupUpdated(chatId, serializeGroup(chat));
    }

    return buildGroupResponse(chat, userId);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('addMembers failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to add members', 'GROUP_ADD_MEMBERS_FAILED');
  }
}

async function removeMember(actorId, chatId, targetUserId) {
  try {
    const chat = await loadActiveGroupChat(chatId);
    await requireAdmin(chatId, actorId);

    if (String(actorId) === String(targetUserId)) {
      throw new ApiError(400, 'Use leave to remove yourself', 'USE_LEAVE');
    }

    const target = await ChatMember.findOne({
      chatId,
      userId: targetUserId,
      leftAt: null,
    });
    if (!target) {
      throw new ApiError(404, 'Member not found', 'MEMBER_NOT_FOUND');
    }

    if (target.role === 'admin') {
      const adminCount = await countActiveAdmins(chatId);
      if (adminCount <= 1) {
        throw new ApiError(
          400,
          'Cannot remove the last admin. Promote another member first.',
          'LAST_ADMIN',
        );
      }
    }

    target.leftAt = new Date();
    await target.save();

    const actorName = await resolveDisplayName(actorId);
    const targetName = await resolveDisplayName(targetUserId);
    await createSystemMessage({
      chatId,
      actorId,
      plaintextPreview: `${actorName} removed ${targetName}`,
      systemKind: 'member_removed',
      targetId: targetUserId,
    });

    await leaveSocketsFromChat([targetUserId], chatId);
    emitGroupMemberRemoved(chatId, targetUserId, 'kick');
    emitGroupUpdated(chatId, serializeGroup(chat));

    return buildGroupResponse(chat, actorId);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('removeMember failed', {
      message: error.message,
      actorId,
      chatId,
      targetUserId,
    });
    throw new ApiError(500, 'Failed to remove member', 'GROUP_REMOVE_MEMBER_FAILED');
  }
}

async function leaveGroup(userId, chatId) {
  try {
    const chat = await loadActiveGroupChat(chatId);
    const membership = await requireActiveMembership(chatId, userId);

    if (membership.role === 'admin') {
      const adminCount = await countActiveAdmins(chatId);
      if (adminCount <= 1) {
        const otherMember = await ChatMember.findOne({
          chatId,
          leftAt: null,
          userId: { $ne: userId },
        }).sort({ joinedAt: 1 });

        if (otherMember) {
          otherMember.role = 'admin';
          await otherMember.save();
          const actorName = await resolveDisplayName(userId);
          const promotedName = await resolveDisplayName(otherMember.userId);
          await createSystemMessage({
            chatId,
            actorId: userId,
            plaintextPreview: `${actorName} made ${promotedName} an admin`,
            systemKind: 'member_promoted',
            targetId: otherMember.userId,
          });
        }
      }
    }

    membership.leftAt = new Date();
    await membership.save();

    const actorName = await resolveDisplayName(userId);
    await createSystemMessage({
      chatId,
      actorId: userId,
      plaintextPreview: `${actorName} left`,
      systemKind: 'member_left',
      targetId: userId,
    });

    await leaveSocketsFromChat([userId], chatId);
    emitGroupMemberRemoved(chatId, userId, 'leave');
    emitGroupUpdated(chatId, serializeGroup(chat));

    logger.info('User left group', { chatId: String(chatId), userId: String(userId) });
    return { left: true, chatId: String(chatId) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('leaveGroup failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to leave group', 'GROUP_LEAVE_FAILED');
  }
}

async function promoteMember(actorId, chatId, targetUserId) {
  try {
    const chat = await loadActiveGroupChat(chatId);
    await requireAdmin(chatId, actorId);

    const target = await ChatMember.findOne({
      chatId,
      userId: targetUserId,
      leftAt: null,
    });
    if (!target) {
      throw new ApiError(404, 'Member not found', 'MEMBER_NOT_FOUND');
    }
    if (target.role === 'admin') {
      return buildGroupResponse(chat, actorId);
    }

    target.role = 'admin';
    await target.save();

    const actorName = await resolveDisplayName(actorId);
    const targetName = await resolveDisplayName(targetUserId);
    await createSystemMessage({
      chatId,
      actorId,
      plaintextPreview: `${actorName} made ${targetName} an admin`,
      systemKind: 'member_promoted',
      targetId: targetUserId,
    });

    emitGroupUpdated(chatId, serializeGroup(chat));
    return buildGroupResponse(chat, actorId);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('promoteMember failed', {
      message: error.message,
      actorId,
      chatId,
      targetUserId,
    });
    throw new ApiError(500, 'Failed to promote member', 'GROUP_PROMOTE_FAILED');
  }
}

async function demoteMember(actorId, chatId, targetUserId) {
  try {
    const chat = await loadActiveGroupChat(chatId);
    await requireAdmin(chatId, actorId);

    const target = await ChatMember.findOne({
      chatId,
      userId: targetUserId,
      leftAt: null,
    });
    if (!target) {
      throw new ApiError(404, 'Member not found', 'MEMBER_NOT_FOUND');
    }
    if (target.role !== 'admin') {
      return buildGroupResponse(chat, actorId);
    }

    const adminCount = await countActiveAdmins(chatId);
    if (adminCount <= 1) {
      throw new ApiError(
        400,
        'Cannot demote the last admin. Promote another member first.',
        'LAST_ADMIN',
      );
    }

    target.role = 'member';
    await target.save();

    const actorName = await resolveDisplayName(actorId);
    const targetName = await resolveDisplayName(targetUserId);
    await createSystemMessage({
      chatId,
      actorId,
      plaintextPreview: `${actorName} removed ${targetName} as admin`,
      systemKind: 'member_demoted',
      targetId: targetUserId,
    });

    emitGroupUpdated(chatId, serializeGroup(chat));
    return buildGroupResponse(chat, actorId);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('demoteMember failed', {
      message: error.message,
      actorId,
      chatId,
      targetUserId,
    });
    throw new ApiError(500, 'Failed to demote member', 'GROUP_DEMOTE_FAILED');
  }
}

async function createIconUploadUrl(userId, chatId) {
  try {
    const chat = await loadActiveGroupChat(chatId);
    const membership = await requireActiveMembership(chatId, userId);

    if (membership.role !== 'admin') {
      throw new ApiError(403, 'Only admins can update the group icon', 'ADMIN_REQUIRED');
    }
    if (chat.group?.adminsOnlyEditInfo && membership.role !== 'admin') {
      throw new ApiError(403, 'Only admins can edit group info', 'ADMINS_ONLY_EDIT_INFO');
    }

    if (!isCloudinaryConfigured()) {
      throw new ApiError(
        503,
        'Media uploads are not configured. Set CLOUDINARY_* in .env',
        'CLOUDINARY_NOT_CONFIGURED',
      );
    }

    return createSignedGroupIconUpload(String(chatId), String(userId));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('createIconUploadUrl failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to create icon upload URL', 'GROUP_ICON_URL_FAILED');
  }
}

async function confirmIconUpload(userId, chatId, { publicId, secureUrl }) {
  try {
    const chat = await loadActiveGroupChat(chatId);
    const membership = await requireActiveMembership(chatId, userId);

    if (membership.role !== 'admin') {
      throw new ApiError(403, 'Only admins can update the group icon', 'ADMIN_REQUIRED');
    }

    if (!String(publicId).includes(String(chatId))) {
      throw new ApiError(400, 'Icon publicId does not belong to this group', 'INVALID_ICON');
    }

    chat.group.iconMediaKey = publicId;
    chat.group.iconUrl = secureUrl;
    await chat.save();

    emitGroupUpdated(chatId, serializeGroup(chat));
    logger.info('Group icon confirmed', { chatId: String(chatId), userId: String(userId) });
    return buildGroupResponse(chat, userId);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('confirmIconUpload failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to confirm group icon', 'GROUP_ICON_CONFIRM_FAILED');
  }
}

function generateInviteCode() {
  return crypto.randomBytes(12).toString('base64url');
}

async function createInviteLink(userId, chatId) {
  try {
    await loadActiveGroupChat(chatId);
    await requireAdmin(chatId, userId);

    await GroupInviteLink.updateMany(
      { chatId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );

    const link = await GroupInviteLink.create({
      chatId,
      code: generateInviteCode(),
      createdBy: userId,
      expiresAt: null,
      maxUses: null,
      useCount: 0,
    });

    logger.info('Group invite link created', {
      chatId: String(chatId),
      userId: String(userId),
      code: link.code,
    });

    return { inviteLink: link.toInviteJSON() };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('createInviteLink failed', { message: error.message, userId, chatId });
    throw new ApiError(500, 'Failed to create invite link', 'INVITE_LINK_FAILED');
  }
}

async function joinByInviteCode(userId, code) {
  try {
    const invite = await GroupInviteLink.findOne({ code: String(code).trim() });
    if (!invite || !invite.isUsable()) {
      throw new ApiError(404, 'Invite link is invalid or expired', 'INVALID_INVITE');
    }

    const chat = await loadActiveGroupChat(invite.chatId);
    const existing = await ChatMember.findOne({ chatId: chat._id, userId });
    if (existing && !existing.leftAt) {
      return buildGroupResponse(chat, userId);
    }

    const activeCount = await ChatMember.countDocuments({
      chatId: chat._id,
      leftAt: null,
    });
    if (activeCount >= MAX_GROUP_MEMBERS) {
      throw new ApiError(400, 'This group is full', 'GROUP_FULL');
    }

    await upsertMembership(chat._id, userId, { role: 'member' });
    invite.useCount = (invite.useCount || 0) + 1;
    await invite.save();

    const joinerName = await resolveDisplayName(userId);
    await createSystemMessage({
      chatId: chat._id,
      actorId: userId,
      plaintextPreview: `${joinerName} joined via invite link`,
      systemKind: 'member_joined_invite',
      targetId: userId,
    });

    const members = await buildMembersPayload(chat._id);
    const joined = members.find((m) => m.userId === String(userId));
    await joinSocketsToChat([userId], chat._id);
    if (joined) {
      emitGroupMemberAdded(chat._id, [joined]);
    }
    emitGroupUpdated(chat._id, serializeGroup(chat));

    return buildGroupResponse(chat, userId);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('joinByInviteCode failed', { message: error.message, userId, code });
    throw new ApiError(500, 'Failed to join group', 'GROUP_JOIN_FAILED');
  }
}

module.exports = {
  MAX_GROUP_MEMBERS,
  createGroup,
  getGroup,
  patchGroup,
  addMembers,
  removeMember,
  leaveGroup,
  promoteMember,
  demoteMember,
  createIconUploadUrl,
  confirmIconUpload,
  createInviteLink,
  joinByInviteCode,
  serializeGroup,
  emitGroupMemberAdded,
  emitGroupMemberRemoved,
  emitGroupUpdated,
  joinSocketsToChat,
  leaveSocketsFromChat,
};
