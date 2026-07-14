const User = require('../models/User');
const Device = require('../models/Device');
const ApiError = require('../utils/ApiError');
const { verifyAccessToken } = require('../utils/tokens');
const asyncHandler = require('../utils/asyncHandler');
const logger = require('../utils/logger');

const authMiddleware = asyncHandler(async (req, _res, next) => {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
      throw new ApiError(401, 'Authentication required', 'UNAUTHORIZED');
    }

    const payload = verifyAccessToken(token);

    const [user, device] = await Promise.all([
      User.findById(payload.userId),
      Device.findById(payload.deviceId),
    ]);

    if (!user) {
      throw new ApiError(401, 'User not found', 'UNAUTHORIZED');
    }
    if (!device || device.revokedAt) {
      throw new ApiError(401, 'Device session is no longer valid', 'DEVICE_REVOKED');
    }
    if (String(device.userId) !== String(user._id)) {
      throw new ApiError(401, 'Token device mismatch', 'UNAUTHORIZED');
    }

    Device.updateOne({ _id: device._id }, { $set: { lastActiveAt: new Date() } }).catch((err) => {
      logger.warn('Failed to bump device lastActiveAt', { message: err.message });
    });

    req.user = user;
    req.userId = user._id.toString();
    req.deviceId = device._id.toString();
    return next();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.warn('authMiddleware failed', { message: error.message });
    throw new ApiError(401, 'Authentication required', 'UNAUTHORIZED');
  }
});

module.exports = authMiddleware;
