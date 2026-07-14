const User = require('../../models/User');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const { createSignedAvatarUpload, isCloudinaryConfigured } = require('../../config/cloudinary');
const { appendSyncEventSafe } = require('../sync/sync.service');
const { SYNC_ENTITY, SYNC_ACTION } = require('../sync/sync.constants');

async function getMyProfile(userId) {
  try {
    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }
    return user.toMeJSON();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('getMyProfile failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to load profile', 'PROFILE_LOAD_FAILED');
  }
}

async function updateMyProfile(userId, payload) {
  try {
    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }

    if (payload.displayName !== undefined) {
      user.displayName = String(payload.displayName).trim();
      if (!user.displayName) {
        throw new ApiError(400, 'Display name cannot be empty', 'INVALID_DISPLAY_NAME');
      }
      if (!user.onboardingCompletedAt) {
        user.onboardingCompletedAt = new Date();
      }
    }

    if (payload.aboutText !== undefined) {
      user.aboutText =
        String(payload.aboutText).trim().slice(0, 140) ||
        'Hey there! I am using NovaChat.';
    }

    if (payload.avatarColor !== undefined) {
      user.avatarColor = payload.avatarColor;
    }

    if (payload.username !== undefined) {
      const nextUsername = payload.username
        ? String(payload.username).trim().toLowerCase()
        : null;
      if (nextUsername) {
        const taken = await User.findOne({
          username: nextUsername,
          _id: { $ne: user._id },
        });
        if (taken) {
          throw new ApiError(409, 'Username is already taken', 'USERNAME_TAKEN');
        }
      }
      user.username = nextUsername || undefined;
    }

    if (payload.lastSeenVisible !== undefined) {
      user.lastSeenVisible = payload.lastSeenVisible;
    }
    if (payload.profilePhotoVisible !== undefined) {
      user.profilePhotoVisible = payload.profilePhotoVisible;
    }
    if (payload.aboutVisible !== undefined) {
      user.aboutVisible = payload.aboutVisible;
    }
    if (payload.readReceiptsEnabled !== undefined) {
      user.readReceiptsEnabled = payload.readReceiptsEnabled;
    }

    await user.save();

    const privacyTouched =
      payload.lastSeenVisible !== undefined ||
      payload.profilePhotoVisible !== undefined ||
      payload.aboutVisible !== undefined ||
      payload.readReceiptsEnabled !== undefined;

    const profileTouched =
      payload.displayName !== undefined ||
      payload.aboutText !== undefined ||
      payload.avatarColor !== undefined ||
      payload.username !== undefined;

    if (privacyTouched || profileTouched) {
      await appendSyncEventSafe(userId, {
        entityType: SYNC_ENTITY.USER,
        entityId: userId,
        action: SYNC_ACTION.USER_PROFILE_PATCH,
        payload: {
          displayName: user.displayName,
          aboutText: user.aboutText,
          avatarColor: user.avatarColor,
          username: user.username || null,
          lastSeenVisible: user.lastSeenVisible,
          profilePhotoVisible: user.profilePhotoVisible,
          aboutVisible: user.aboutVisible,
          readReceiptsEnabled: user.readReceiptsEnabled,
        },
      });
    }

    logger.info('Profile updated', { userId: String(userId) });
    return user.toMeJSON();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.code === 11000) {
      throw new ApiError(409, 'Username is already taken', 'USERNAME_TAKEN');
    }
    logger.error('updateMyProfile failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to update profile', 'PROFILE_UPDATE_FAILED');
  }
}

async function createAvatarUploadUrl(userId) {
  try {
    if (!isCloudinaryConfigured()) {
      throw new ApiError(
        503,
        'Media uploads are not configured. Set CLOUDINARY_* in .env',
        'CLOUDINARY_NOT_CONFIGURED',
      );
    }
    const upload = createSignedAvatarUpload(String(userId));
    return upload;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('createAvatarUploadUrl failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to create avatar upload URL', 'AVATAR_UPLOAD_URL_FAILED');
  }
}

async function confirmAvatarUpload(userId, { publicId, secureUrl }) {
  try {
    if (!String(publicId).includes(String(userId))) {
      throw new ApiError(400, 'Avatar publicId does not belong to this user', 'INVALID_AVATAR');
    }

    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }

    user.avatarMediaKey = publicId;
    user.avatarUrl = secureUrl;
    await user.save();

    logger.info('Avatar confirmed', { userId: String(userId) });
    return user.toMeJSON();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('confirmAvatarUpload failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to confirm avatar', 'AVATAR_CONFIRM_FAILED');
  }
}

async function getPublicProfile(viewerId, targetUserId) {
  try {
    const user = await User.findById(targetUserId);
    if (!user) {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }

    const isSelf = String(viewerId) === String(targetUserId);
    return user.toPublicJSON({ includePrivateFields: isSelf });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('getPublicProfile failed', {
      message: error.message,
      viewerId,
      targetUserId,
    });
    throw new ApiError(500, 'Failed to load public profile', 'PUBLIC_PROFILE_FAILED');
  }
}

module.exports = {
  getMyProfile,
  updateMyProfile,
  createAvatarUploadUrl,
  confirmAvatarUpload,
  getPublicProfile,
};
