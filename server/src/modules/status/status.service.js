const mongoose = require('mongoose');
const StatusUpdate = require('../../models/StatusUpdate');
const StatusView = require('../../models/StatusView');
const Contact = require('../../models/Contact');
const User = require('../../models/User');
const MediaAttachment = require('../../models/MediaAttachment');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const { STATUS_TTL_MS } = require('../../models/StatusUpdate');
const { scheduleStatusExpiry } = require('../../jobs/queues');

const MAX_ACTIVE_STATUSES_PER_USER = 30;
const DEFAULT_BG_COLORS = [
  '#16A34A',
  '#22C55E',
  '#0B0D10',
  '#3B82F6',
  '#F97316',
  '#EF4444',
];

async function expireDueStatuses() {
  const now = new Date();
  const result = await StatusUpdate.updateMany(
    {
      deletedAt: null,
      expiresAt: { $lte: now },
    },
    { $set: { deletedAt: now } },
  );
  return result.modifiedCount || 0;
}

function isActiveFilter(now = new Date()) {
  return {
    deletedAt: null,
    expiresAt: { $gt: now },
  };
}

async function getContactUserIds(ownerId) {
  const contacts = await Contact.find({
    ownerId,
    contactUserId: { $ne: null },
  }).select('contactUserId');
  return contacts.map((c) => c.contactUserId.toString());
}

async function canViewerSeeAuthor(viewerId, authorId, privacy, allowUserIds, excludeUserIds) {
  if (String(viewerId) === String(authorId)) return true;

  const excluded = (excludeUserIds || []).some((id) => String(id) === String(viewerId));
  if (excluded) return false;

  if (privacy === 'nobody') return false;

  if (privacy === 'everyone') return true;

  const allowList = allowUserIds || [];
  if (allowList.length) {
    return allowList.some((id) => String(id) === String(viewerId));
  }

  const contact = await Contact.findOne({
    ownerId: authorId,
    contactUserId: viewerId,
  }).select('_id');
  return Boolean(contact);
}

async function claimMediaForStatus(userId, mediaAttachmentId) {
  if (!mongoose.isValidObjectId(mediaAttachmentId)) {
    throw new ApiError(400, 'Invalid media attachment id', 'INVALID_MEDIA_ID');
  }

  const attachment = await MediaAttachment.findById(mediaAttachmentId);
  if (!attachment) {
    throw new ApiError(404, 'Media not found', 'MEDIA_NOT_FOUND');
  }
  if (String(attachment.uploaderId) !== String(userId)) {
    throw new ApiError(403, 'Media does not belong to you', 'MEDIA_FORBIDDEN');
  }
  if (attachment.type !== 'image') {
    throw new ApiError(400, 'Only image media is supported for status', 'MEDIA_TYPE_MISMATCH');
  }
  if (attachment.status === 'failed') {
    throw new ApiError(400, 'Media upload failed', 'MEDIA_FAILED');
  }
  if (attachment.messageId) {
    throw new ApiError(409, 'Media already attached to a message', 'MEDIA_ALREADY_ATTACHED');
  }

  return attachment;
}

function serializeStatus(doc, { viewedByMe = false } = {}) {
  return doc.toStatusJSON({ viewedByMe });
}

async function loadViewedSet(viewerId, statusIds) {
  if (!statusIds.length) return new Set();
  const views = await StatusView.find({
    viewerId,
    statusId: { $in: statusIds },
  }).select('statusId');
  return new Set(views.map((v) => v.statusId.toString()));
}

async function createStatus(userId, payload) {
  try {
    await expireDueStatuses();

    const activeCount = await StatusUpdate.countDocuments({
      userId,
      ...isActiveFilter(),
    });
    if (activeCount >= MAX_ACTIVE_STATUSES_PER_USER) {
      throw new ApiError(
        400,
        `You can have at most ${MAX_ACTIVE_STATUSES_PER_USER} active statuses`,
        'STATUS_LIMIT',
      );
    }

    const type = payload.type;
    let mediaAttachment = null;
    let mediaUrl = null;

    if (type === 'image') {
      mediaAttachment = await claimMediaForStatus(userId, payload.mediaAttachmentId);
      mediaUrl = mediaAttachment.secureUrl;
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + STATUS_TTL_MS);
    const text = String(payload.text || '').trim();

    const status = await StatusUpdate.create({
      userId,
      type,
      text: type === 'text' ? text : text.slice(0, 200),
      backgroundColor: payload.backgroundColor || DEFAULT_BG_COLORS[0],
      mediaAttachmentId: mediaAttachment?._id || null,
      mediaUrl,
      privacy: payload.privacy || 'contacts',
      expiresAt,
      viewCount: 0,
    });

    if (mediaAttachment) {
      mediaAttachment.status = 'attached';
      await mediaAttachment.save();
    }

    try {
      await scheduleStatusExpiry(status._id.toString(), expiresAt);
    } catch (scheduleError) {
      logger.warn('Could not schedule status expiry job', {
        message: scheduleError.message,
        statusId: status._id.toString(),
      });
    }

    logger.info('Status created', {
      statusId: status._id.toString(),
      userId: String(userId),
      type,
    });

    return { status: serializeStatus(status, { viewedByMe: true }) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('createStatus failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to create status', 'STATUS_CREATE_FAILED');
  }
}

async function deleteStatus(userId, statusId) {
  try {
    if (!mongoose.isValidObjectId(statusId)) {
      throw new ApiError(400, 'Invalid status id', 'INVALID_STATUS_ID');
    }

    const status = await StatusUpdate.findById(statusId);
    if (!status || status.deletedAt) {
      throw new ApiError(404, 'Status not found', 'STATUS_NOT_FOUND');
    }
    if (String(status.userId) !== String(userId)) {
      throw new ApiError(403, 'You can only delete your own status', 'STATUS_FORBIDDEN');
    }

    status.deletedAt = new Date();
    await status.save();

    logger.info('Status deleted', {
      statusId: String(statusId),
      userId: String(userId),
    });

    return { deleted: true, id: String(statusId) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('deleteStatus failed', { message: error.message, userId, statusId });
    throw new ApiError(500, 'Failed to delete status', 'STATUS_DELETE_FAILED');
  }
}

async function buildAuthorBucket(authorUser, statuses, viewedSet, localName = null) {
  const items = statuses.map((s) =>
    serializeStatus(s, { viewedByMe: viewedSet.has(s._id.toString()) }),
  );
  const hasUnviewed = items.some((item) => !item.viewedByMe);
  const latestAt = items.reduce((max, item) => {
    const t = new Date(item.createdAt).getTime();
    return t > max ? t : max;
  }, 0);

  const publicUser = authorUser.toPublicJSON
    ? authorUser.toPublicJSON()
    : authorUser;

  return {
    userId: publicUser.id || authorUser._id.toString(),
    user: {
      ...publicUser,
      displayName: localName || publicUser.displayName || 'NovaChat user',
    },
    items,
    hasUnviewed,
    latestAt: latestAt ? new Date(latestAt) : null,
    itemCount: items.length,
  };
}

async function getFeed(viewerId) {
  try {
    await expireDueStatuses();

    const contactUserIds = await getContactUserIds(viewerId);
    const contactIdSet = new Set(contactUserIds);

    const contacts = await Contact.find({
      ownerId: viewerId,
      contactUserId: { $in: contactUserIds },
    }).select('contactUserId localName');
    const localNameByUser = new Map(
      contacts.map((c) => [c.contactUserId.toString(), c.localName || null]),
    );

    const candidateAuthorIds = [
      ...new Set([String(viewerId), ...contactUserIds]),
    ];

    const statuses = await StatusUpdate.find({
      userId: { $in: candidateAuthorIds },
      ...isActiveFilter(),
    }).sort({ createdAt: 1 });

    const visible = [];
    for (const status of statuses) {
      const authorId = status.userId.toString();
      if (authorId === String(viewerId)) {
        visible.push(status);
        continue;
      }
      const allowed = await canViewerSeeAuthor(
        viewerId,
        authorId,
        status.privacy,
        status.allowUserIds,
        status.excludeUserIds,
      );
      if (!allowed) continue;
      if (status.privacy === 'contacts' && !contactIdSet.has(authorId)) {
        continue;
      }
      visible.push(status);
    }

    const statusIds = visible.map((s) => s._id);
    const viewedSet = await loadViewedSet(viewerId, statusIds);

    const byAuthor = new Map();
    for (const status of visible) {
      const key = status.userId.toString();
      if (!byAuthor.has(key)) byAuthor.set(key, []);
      byAuthor.get(key).push(status);
    }

    const authorIds = [...byAuthor.keys()];
    const users = await User.find({ _id: { $in: authorIds } });
    const userById = new Map(users.map((u) => [u._id.toString(), u]));

    let myStatus = null;
    const recent = [];
    const viewed = [];

    for (const [authorId, authorStatuses] of byAuthor.entries()) {
      const user = userById.get(authorId);
      if (!user) continue;
      const bucket = await buildAuthorBucket(
        user,
        authorStatuses,
        viewedSet,
        localNameByUser.get(authorId),
      );

      if (authorId === String(viewerId)) {
        myStatus = bucket;
        continue;
      }

      if (bucket.hasUnviewed) recent.push(bucket);
      else viewed.push(bucket);
    }

    recent.sort((a, b) => new Date(b.latestAt) - new Date(a.latestAt));
    viewed.sort((a, b) => new Date(b.latestAt) - new Date(a.latestAt));

    return {
      myStatus,
      recent,
      viewed,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('getFeed failed', { message: error.message, viewerId });
    throw new ApiError(500, 'Failed to load status feed', 'STATUS_FEED_FAILED');
  }
}

async function getUserStatuses(viewerId, targetUserId) {
  try {
    await expireDueStatuses();

    if (!mongoose.isValidObjectId(targetUserId)) {
      throw new ApiError(400, 'Invalid user id', 'INVALID_USER_ID');
    }

    const user = await User.findById(targetUserId);
    if (!user) {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }

    const statuses = await StatusUpdate.find({
      userId: targetUserId,
      ...isActiveFilter(),
    }).sort({ createdAt: 1 });

    const visible = [];
    for (const status of statuses) {
      const allowed = await canViewerSeeAuthor(
        viewerId,
        targetUserId,
        status.privacy,
        status.allowUserIds,
        status.excludeUserIds,
      );
      if (allowed) visible.push(status);
    }

    if (!visible.length && String(viewerId) !== String(targetUserId)) {
      throw new ApiError(404, 'No status available', 'STATUS_NOT_FOUND');
    }

    const viewedSet = await loadViewedSet(
      viewerId,
      visible.map((s) => s._id),
    );

    const contact = await Contact.findOne({
      ownerId: viewerId,
      contactUserId: targetUserId,
    }).select('localName');

    const bucket = await buildAuthorBucket(
      user,
      visible,
      viewedSet,
      contact?.localName || null,
    );

    return { statusGroup: bucket };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('getUserStatuses failed', {
      message: error.message,
      viewerId,
      targetUserId,
    });
    throw new ApiError(500, 'Failed to load user status', 'STATUS_USER_FAILED');
  }
}

async function markViewed(viewerId, statusId) {
  try {
    if (!mongoose.isValidObjectId(statusId)) {
      throw new ApiError(400, 'Invalid status id', 'INVALID_STATUS_ID');
    }

    const status = await StatusUpdate.findById(statusId);
    if (!status || status.deletedAt || status.expiresAt <= new Date()) {
      throw new ApiError(404, 'Status not found', 'STATUS_NOT_FOUND');
    }

    const allowed = await canViewerSeeAuthor(
      viewerId,
      status.userId,
      status.privacy,
      status.allowUserIds,
      status.excludeUserIds,
    );
    if (!allowed) {
      throw new ApiError(403, 'Not allowed to view this status', 'STATUS_FORBIDDEN');
    }

    if (String(status.userId) === String(viewerId)) {
      return { viewed: true, alreadyViewed: true, status: serializeStatus(status, { viewedByMe: true }) };
    }

    let created = false;
    try {
      await StatusView.create({
        statusId: status._id,
        viewerId,
        viewedAt: new Date(),
      });
      created = true;
      status.viewCount = (status.viewCount || 0) + 1;
      await status.save();
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }

    return {
      viewed: true,
      alreadyViewed: !created,
      status: serializeStatus(status, { viewedByMe: true }),
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('markViewed failed', { message: error.message, viewerId, statusId });
    throw new ApiError(500, 'Failed to mark status viewed', 'STATUS_VIEW_FAILED');
  }
}

async function listViews(ownerId, statusId) {
  try {
    if (!mongoose.isValidObjectId(statusId)) {
      throw new ApiError(400, 'Invalid status id', 'INVALID_STATUS_ID');
    }

    const status = await StatusUpdate.findById(statusId);
    if (!status || status.deletedAt) {
      throw new ApiError(404, 'Status not found', 'STATUS_NOT_FOUND');
    }
    if (String(status.userId) !== String(ownerId)) {
      throw new ApiError(403, 'Only the owner can see views', 'STATUS_FORBIDDEN');
    }

    const views = await StatusView.find({ statusId })
      .sort({ viewedAt: -1 })
      .limit(200);

    const viewerIds = views.map((v) => v.viewerId);
    const users = await User.find({ _id: { $in: viewerIds } });
    const userById = new Map(users.map((u) => [u._id.toString(), u.toPublicJSON()]));

    return {
      statusId: String(statusId),
      viewCount: views.length,
      views: views.map((v) =>
        v.toViewJSON(userById.get(v.viewerId.toString()) || null),
      ),
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('listViews failed', { message: error.message, ownerId, statusId });
    throw new ApiError(500, 'Failed to load status views', 'STATUS_VIEWS_FAILED');
  }
}

module.exports = {
  createStatus,
  deleteStatus,
  getFeed,
  getUserStatuses,
  markViewed,
  listViews,
  expireDueStatuses,
  MAX_ACTIVE_STATUSES_PER_USER,
  DEFAULT_BG_COLORS,
};
