const notificationsService = require('../notifications/notifications.service');
const usersService = require('../users/users.service');
const ApiError = require('../../utils/ApiError');
const logger = require('../../utils/logger');

async function getNotificationSettings(userId) {
  return notificationsService.getPreferences(userId);
}

async function updateNotificationSettings(userId, payload) {
  return notificationsService.updatePreferences(userId, payload);
}

async function getPrivacySettings(userId) {
  try {
    const user = await usersService.getMyProfile(userId);
    return {
      privacy: {
        lastSeenVisible: user.lastSeenVisible,
        profilePhotoVisible: user.profilePhotoVisible,
        aboutVisible: user.aboutVisible,
        readReceiptsEnabled: user.readReceiptsEnabled,
      },
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('getPrivacySettings failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to load privacy settings', 'SETTINGS_LOAD_FAILED');
  }
}

module.exports = {
  getNotificationSettings,
  updateNotificationSettings,
  getPrivacySettings,
};
