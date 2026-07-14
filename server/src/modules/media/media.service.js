const mongoose = require('mongoose');
const MediaAttachment = require('../../models/MediaAttachment');
const ChatMember = require('../../models/ChatMember');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const {
  isCloudinaryConfigured,
  createSignedChatMediaUpload,
} = require('../../config/cloudinary');
const {
  MAX_VOICE_DURATION_MS,
  MAX_WAVEFORM_SAMPLES,
} = require('./media.constants');

async function assertChatMemberIfProvided(userId, chatId) {
  if (!chatId) return null;
  if (!mongoose.isValidObjectId(chatId)) {
    throw new ApiError(400, 'Invalid chat id', 'INVALID_CHAT_ID');
  }
  const membership = await ChatMember.findOne({
    chatId,
    userId,
    leftAt: null,
  });
  if (!membership) {
    throw new ApiError(403, 'You are not a member of this chat', 'NOT_CHAT_MEMBER');
  }
  return membership;
}

async function createUploadUrl(userId, { type, chatId }) {
  try {
    if (!isCloudinaryConfigured()) {
      throw new ApiError(
        503,
        'Media uploads are not configured. Set CLOUDINARY_* in .env',
        'CLOUDINARY_NOT_CONFIGURED',
      );
    }

    await assertChatMemberIfProvided(userId, chatId || null);
    const upload = createSignedChatMediaUpload({
      userId: String(userId),
      mediaType: type,
      chatId: chatId || null,
    });

    logger.info('Media upload URL created', {
      userId: String(userId),
      type,
      chatId: chatId || null,
    });

    return upload;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('createUploadUrl failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to create upload URL', 'MEDIA_UPLOAD_URL_FAILED');
  }
}

function normalizeWaveform(waveform) {
  if (!Array.isArray(waveform)) return [];
  return waveform
    .slice(0, MAX_WAVEFORM_SAMPLES)
    .map((n) => {
      const value = Number(n);
      if (Number.isNaN(value)) return 0;
      return Math.max(0, Math.min(1, value));
    });
}

async function confirmMediaUpload(userId, payload) {
  try {
    if (!isCloudinaryConfigured()) {
      throw new ApiError(
        503,
        'Media uploads are not configured. Set CLOUDINARY_* in .env',
        'CLOUDINARY_NOT_CONFIGURED',
      );
    }

    const chatId = payload.chatId || null;
    await assertChatMemberIfProvided(userId, chatId);

    const publicId = String(payload.publicId || '').trim();
    const expectedPrefix = `novachat/chats/`;
    if (!publicId.startsWith(expectedPrefix) || !publicId.includes(String(userId))) {
      throw new ApiError(400, 'Media publicId does not belong to this user', 'INVALID_MEDIA');
    }

    if (payload.type === 'voice') {
      const durationMs = Number(payload.durationMs);
      if (!durationMs || durationMs < 1 || durationMs > MAX_VOICE_DURATION_MS) {
        throw new ApiError(
          400,
          'Voice note must be between 1ms and 3 minutes',
          'VOICE_DURATION_INVALID',
        );
      }
    }

    const existing = await MediaAttachment.findOne({
      uploaderId: userId,
      publicId,
    });
    if (existing) {
      return existing.toMediaJSON();
    }

    const attachment = await MediaAttachment.create({
      uploaderId: userId,
      chatId,
      type: payload.type,
      publicId,
      secureUrl: payload.secureUrl,
      mimeType: payload.mimeType || null,
      bytes: payload.bytes || null,
      width: payload.width || null,
      height: payload.height || null,
      durationMs: payload.durationMs || null,
      waveform: payload.type === 'voice' ? normalizeWaveform(payload.waveform) : undefined,
      status: 'uploaded',
    });

    logger.info('Media confirmed', {
      userId: String(userId),
      mediaId: attachment._id.toString(),
      type: attachment.type,
    });

    return attachment.toMediaJSON();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.code === 11000) {
      const existing = await MediaAttachment.findOne({
        uploaderId: userId,
        publicId: payload.publicId,
      });
      if (existing) return existing.toMediaJSON();
    }
    logger.error('confirmMediaUpload failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to confirm media', 'MEDIA_CONFIRM_FAILED');
  }
}

async function getMediaForUser(userId, mediaId) {
  try {
    if (!mongoose.isValidObjectId(mediaId)) {
      throw new ApiError(400, 'Invalid media id', 'INVALID_MEDIA_ID');
    }

    const attachment = await MediaAttachment.findById(mediaId);
    if (!attachment) {
      throw new ApiError(404, 'Media not found', 'MEDIA_NOT_FOUND');
    }

    if (String(attachment.uploaderId) !== String(userId)) {
      if (!attachment.chatId) {
        throw new ApiError(403, 'Not allowed to access this media', 'MEDIA_FORBIDDEN');
      }
      await assertChatMemberIfProvided(userId, attachment.chatId);
    }

    return attachment.toMediaJSON();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('getMediaForUser failed', { message: error.message, userId, mediaId });
    throw new ApiError(500, 'Failed to load media', 'MEDIA_GET_FAILED');
  }
}

async function claimMediaForSend({ mediaId, chatId, userId, expectedType }) {
  const attachment = await MediaAttachment.findById(mediaId);
  if (!attachment) {
    throw new ApiError(400, 'Media attachment not found', 'MEDIA_NOT_FOUND');
  }
  if (String(attachment.uploaderId) !== String(userId)) {
    throw new ApiError(403, 'Media does not belong to sender', 'MEDIA_FORBIDDEN');
  }
  if (attachment.status === 'failed') {
    throw new ApiError(400, 'Media upload failed', 'MEDIA_FAILED');
  }
  if (attachment.messageId) {
    throw new ApiError(409, 'Media already attached to a message', 'MEDIA_ALREADY_ATTACHED');
  }
  if (expectedType && attachment.type !== expectedType) {
    throw new ApiError(400, 'Media type does not match message type', 'MEDIA_TYPE_MISMATCH');
  }
  if (attachment.chatId && chatId && String(attachment.chatId) !== String(chatId)) {
    throw new ApiError(400, 'Media was uploaded for a different chat', 'MEDIA_CHAT_MISMATCH');
  }
  return attachment;
}

async function attachMediaToMessage({ attachment, messageId, chatId }) {
  attachment.messageId = messageId;
  attachment.chatId = chatId;
  attachment.status = 'attached';
  await attachment.save();
  return attachment;
}

async function buildMediaMetadataFromAttachment(attachment) {
  return {
    mediaAttachmentId: attachment._id.toString(),
    publicId: attachment.publicId,
    secureUrl: attachment.secureUrl,
    mimeType: attachment.mimeType,
    bytes: attachment.bytes,
    width: attachment.width,
    height: attachment.height,
    durationMs: attachment.durationMs,
    waveform: attachment.waveform || [],
  };
}

module.exports = {
  createUploadUrl,
  confirmMediaUpload,
  getMediaForUser,
  claimMediaForSend,
  attachMediaToMessage,
  buildMediaMetadataFromAttachment,
  MAX_VOICE_DURATION_MS,
};
