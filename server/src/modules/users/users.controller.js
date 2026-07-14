const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const usersService = require('./users.service');

const getMe = asyncHandler(async (req, res) => {
  const user = await usersService.getMyProfile(req.userId);
  return success(res, { user });
});

const updateMe = asyncHandler(async (req, res) => {
  const user = await usersService.updateMyProfile(req.userId, req.body);
  return success(res, { user });
});

const createAvatarUploadUrl = asyncHandler(async (req, res) => {
  const upload = await usersService.createAvatarUploadUrl(req.userId);
  return success(res, { upload });
});

const confirmAvatar = asyncHandler(async (req, res) => {
  const user = await usersService.confirmAvatarUpload(req.userId, req.body);
  return success(res, { user });
});

const getPublicProfile = asyncHandler(async (req, res) => {
  const user = await usersService.getPublicProfile(req.userId, req.params.id);
  return success(res, { user });
});

module.exports = {
  getMe,
  updateMe,
  createAvatarUploadUrl,
  confirmAvatar,
  getPublicProfile,
};
