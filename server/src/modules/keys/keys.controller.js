const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const keysService = require('./keys.service');

const uploadBundle = asyncHandler(async (req, res) => {
  const data = await keysService.uploadBundle(req.userId, req.deviceId, req.body);
  return success(res, data, 201);
});

const topUpPreKeys = asyncHandler(async (req, res) => {
  const data = await keysService.topUpPreKeys(req.userId, req.deviceId, req.body);
  return success(res, data);
});

const getOwnBundle = asyncHandler(async (req, res) => {
  const data = await keysService.getOwnBundle(req.userId, req.deviceId);
  return success(res, data);
});

const getUserBundles = asyncHandler(async (req, res) => {
  const data = await keysService.fetchUserBundles(req.userId, req.params.userId, {
    deviceId: req.query.deviceId || null,
    consume: req.query.consume !== false && req.query.consume !== 'false',
  });
  return success(res, data);
});

module.exports = {
  uploadBundle,
  topUpPreKeys,
  getOwnBundle,
  getUserBundles,
};
