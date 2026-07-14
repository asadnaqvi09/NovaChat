const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const mediaService = require('./media.service');

const createUploadUrl = asyncHandler(async (req, res) => {
  const upload = await mediaService.createUploadUrl(req.userId, req.body);
  return success(res, { upload });
});

const confirmMedia = asyncHandler(async (req, res) => {
  const media = await mediaService.confirmMediaUpload(req.userId, req.body);
  return success(res, { media }, 201);
});

const getMedia = asyncHandler(async (req, res) => {
  const media = await mediaService.getMediaForUser(req.userId, req.params.id);
  return success(res, { media });
});

module.exports = {
  createUploadUrl,
  confirmMedia,
  getMedia,
};
