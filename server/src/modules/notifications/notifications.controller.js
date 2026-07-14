const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const notificationsService = require('./notifications.service');

const registerToken = asyncHandler(async (req, res) => {
  const data = await notificationsService.registerPushToken(
    req.userId,
    req.deviceId,
    req.body,
  );
  return success(res, data);
});

const clearToken = asyncHandler(async (req, res) => {
  const data = await notificationsService.clearPushToken(req.userId, req.deviceId);
  return success(res, data);
});

const getPreferences = asyncHandler(async (req, res) => {
  const data = await notificationsService.getPreferences(req.userId);
  return success(res, data);
});

const updatePreferences = asyncHandler(async (req, res) => {
  const data = await notificationsService.updatePreferences(req.userId, req.body);
  return success(res, data);
});

const health = asyncHandler(async (_req, res) => {
  return success(res, {
    module: 'notifications',
    status: 'ok',
    ...notificationsService.getPushStatus(),
  });
});

module.exports = {
  registerToken,
  clearToken,
  getPreferences,
  updatePreferences,
  health,
};
