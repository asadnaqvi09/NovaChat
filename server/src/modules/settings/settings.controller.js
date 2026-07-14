const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const settingsService = require('./settings.service');

const getNotifications = asyncHandler(async (req, res) => {
  const data = await settingsService.getNotificationSettings(req.userId);
  return success(res, data);
});

const patchNotifications = asyncHandler(async (req, res) => {
  const data = await settingsService.updateNotificationSettings(req.userId, req.body);
  return success(res, data);
});

const getPrivacy = asyncHandler(async (req, res) => {
  const data = await settingsService.getPrivacySettings(req.userId);
  return success(res, data);
});

const health = asyncHandler(async (_req, res) => {
  return success(res, { module: 'settings', status: 'ok' });
});

module.exports = {
  getNotifications,
  patchNotifications,
  getPrivacy,
  health,
};
