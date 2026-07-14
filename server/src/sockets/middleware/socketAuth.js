const User = require('../../models/User');
const Device = require('../../models/Device');
const logger = require('../../utils/logger');
const { verifyAccessToken } = require('../../utils/tokens');

async function socketAuth(socket, next) {
  try {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) {
      return next(new Error('Authentication required'));
    }

    const payload = verifyAccessToken(token);
    const [user, device] = await Promise.all([
      User.findById(payload.userId),
      Device.findById(payload.deviceId),
    ]);

    if (!user) {
      return next(new Error('User not found'));
    }
    if (!device || device.revokedAt) {
      return next(new Error('Device session revoked'));
    }
    if (String(device.userId) !== String(user._id)) {
      return next(new Error('Token device mismatch'));
    }

    socket.data.userId = user._id.toString();
    socket.data.deviceId = device._id.toString();
    socket.join(`user:${socket.data.userId}`);

    Device.updateOne({ _id: device._id }, { $set: { lastActiveAt: new Date() } }).catch((err) => {
      logger.warn('socketAuth lastActiveAt bump failed', { message: err.message });
    });

    return next();
  } catch (error) {
    logger.warn('socketAuth rejected connection', { message: error.message });
    return next(new Error('Authentication failed'));
  }
}

module.exports = socketAuth;
