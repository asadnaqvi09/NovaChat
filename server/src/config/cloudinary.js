const cloudinary = require('cloudinary').v2;
const config = require('./index');
const logger = require('../utils/logger');
const ApiError = require('../utils/ApiError');
const { MEDIA_RESOURCE_TYPES } = require('../modules/media/media.constants');

let configured = false;

function isCloudinaryConfigured() {
  return Boolean(
    config.cloudinary.cloudName &&
      config.cloudinary.apiKey &&
      config.cloudinary.apiSecret,
  );
}

function ensureCloudinaryReady() {
  if (!isCloudinaryConfigured()) {
    logger.warn('Cloudinary credentials missing');
    throw new ApiError(
      503,
      'Media uploads are not configured. Set CLOUDINARY_* in .env',
      'CLOUDINARY_NOT_CONFIGURED',
    );
  }

  if (!configured) {
    cloudinary.config({
      cloud_name: config.cloudinary.cloudName,
      api_key: config.cloudinary.apiKey,
      api_secret: config.cloudinary.apiSecret,
      secure: true,
    });
    configured = true;
  }

  return cloudinary;
}

function createSignedAvatarUpload(userId) {
  try {
    const client = ensureCloudinaryReady();
    const timestamp = Math.round(Date.now() / 1000);
    const publicId = `novachat/avatars/${userId}/avatar_${timestamp}`;
    const paramsToSign = {
      timestamp,
      public_id: publicId,
    };
    const signature = client.utils.api_sign_request(
      paramsToSign,
      config.cloudinary.apiSecret,
    );

    return {
      cloudName: config.cloudinary.cloudName,
      apiKey: config.cloudinary.apiKey,
      timestamp,
      publicId,
      signature,
      resourceType: 'image',
      uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudinary.cloudName}/image/upload`,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('createSignedAvatarUpload failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to create upload signature', 'UPLOAD_SIGNATURE_FAILED');
  }
}

function createSignedGroupIconUpload(chatId, userId) {
  try {
    const client = ensureCloudinaryReady();
    const timestamp = Math.round(Date.now() / 1000);
    const publicId = `novachat/groups/${chatId}/icon_${userId}_${timestamp}`;
    const paramsToSign = {
      timestamp,
      public_id: publicId,
    };
    const signature = client.utils.api_sign_request(
      paramsToSign,
      config.cloudinary.apiSecret,
    );

    return {
      cloudName: config.cloudinary.cloudName,
      apiKey: config.cloudinary.apiKey,
      timestamp,
      publicId,
      signature,
      resourceType: 'image',
      uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudinary.cloudName}/image/upload`,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('createSignedGroupIconUpload failed', {
      message: error.message,
      chatId,
      userId,
    });
    throw new ApiError(500, 'Failed to create upload signature', 'UPLOAD_SIGNATURE_FAILED');
  }
}

function createSignedChatMediaUpload({ userId, mediaType, chatId }) {
  try {
    const client = ensureCloudinaryReady();
    const timestamp = Math.round(Date.now() / 1000);
    const resourceType = MEDIA_RESOURCE_TYPES[mediaType] || 'image';
    const folder = mediaType === 'voice' ? 'voice' : mediaType === 'image' ? 'images' : 'files';
    const chatSegment = chatId ? String(chatId) : 'draft';
    const publicId = `novachat/chats/${chatSegment}/${folder}/${userId}_${timestamp}`;
    const paramsToSign = {
      timestamp,
      public_id: publicId,
    };
    const signature = client.utils.api_sign_request(
      paramsToSign,
      config.cloudinary.apiSecret,
    );

    return {
      cloudName: config.cloudinary.cloudName,
      apiKey: config.cloudinary.apiKey,
      timestamp,
      publicId,
      signature,
      resourceType,
      mediaType,
      chatId: chatId ? String(chatId) : null,
      uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudinary.cloudName}/${resourceType}/upload`,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('createSignedChatMediaUpload failed', {
      message: error.message,
      userId,
      mediaType,
    });
    throw new ApiError(500, 'Failed to create upload signature', 'UPLOAD_SIGNATURE_FAILED');
  }
}

module.exports = {
  isCloudinaryConfigured,
  ensureCloudinaryReady,
  createSignedAvatarUpload,
  createSignedGroupIconUpload,
  createSignedChatMediaUpload,
};
