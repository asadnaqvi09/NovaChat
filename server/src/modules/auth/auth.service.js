const User = require('../../models/User');
const Device = require('../../models/Device');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const { normalizeToE164, maskPhoneNumber } = require('../../utils/phone');
const otpService = require('./otp.service');
const jwtService = require('./jwt.service');

function buildDevicePayload(device = {}) {
  const platform = ['ios', 'android', 'web'].includes(device.platform)
    ? device.platform
    : 'unknown';

  return {
    platform,
    pushToken: device.pushToken || null,
    appVersion: device.appVersion || null,
    deviceName: device.deviceName || null,
    lastActiveAt: new Date(),
    revokedAt: null,
  };
}

async function requestOtp({ phone, defaultCountry, ip }) {
  const phoneE164 = normalizeToE164(phone, defaultCountry || 'US');
  return otpService.requestOtp(phoneE164, ip);
}

async function verifyOtpAndCreateSession({ phone, otp, device, defaultCountry }) {
  try {
    const phoneE164 = normalizeToE164(phone, defaultCountry || 'US');
    await otpService.verifyOtp(phoneE164, otp);

    let user = await User.findOne({ phoneNumber: phoneE164 });
    let isNewUser = false;

    if (!user) {
      user = await User.create({ phoneNumber: phoneE164 });
      isNewUser = true;
      logger.info('Created new user from OTP verify', { userId: user._id.toString() });
    }

    const deviceFields = buildDevicePayload(device);
    const deviceDoc = await Device.create({
      userId: user._id,
      ...deviceFields,
    });

    const tokens = await jwtService.createTokenPair({
      userId: user._id,
      deviceId: deviceDoc._id,
    });

    const needsProfileSetup = !user.onboardingCompletedAt || !user.displayName;

    logger.info('Session created', {
      userId: user._id.toString(),
      deviceId: deviceDoc._id.toString(),
      phone: maskPhoneNumber(phoneE164),
      isNewUser,
    });

    return {
      user: user.toMeJSON(),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      deviceId: deviceDoc._id.toString(),
      isNewUser,
      needsProfileSetup,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('verifyOtpAndCreateSession failed', { message: error.message });
    throw new ApiError(500, 'Failed to verify OTP and create session', 'AUTH_VERIFY_FAILED');
  }
}

async function refreshAccessToken({ refreshToken }) {
  try {
    const rotated = await jwtService.rotateRefreshToken(refreshToken);
    const user = await User.findById(rotated.userId);
    if (!user) {
      throw new ApiError(401, 'User no longer exists', 'USER_NOT_FOUND');
    }

    const device = await Device.findById(rotated.deviceId);
    if (!device || device.revokedAt) {
      throw new ApiError(401, 'Device session revoked', 'DEVICE_REVOKED');
    }

    return {
      user: user.toMeJSON(),
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
      deviceId: rotated.deviceId,
      needsProfileSetup: !user.onboardingCompletedAt || !user.displayName,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('refreshAccessToken failed', { message: error.message });
    throw new ApiError(401, 'Unable to refresh token', 'REFRESH_FAILED');
  }
}

async function listSessions(userId, currentDeviceId) {
  try {
    const devices = await Device.find({
      userId,
      revokedAt: null,
    }).sort({ lastActiveAt: -1 });

    return devices.map((d) => d.toSessionJSON(String(d._id) === String(currentDeviceId)));
  } catch (error) {
    logger.error('listSessions failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to list sessions', 'SESSIONS_LIST_FAILED');
  }
}

async function revokeSession(userId, deviceIdToRevoke, currentDeviceId) {
  try {
    const device = await Device.findOne({ _id: deviceIdToRevoke, userId });
    if (!device || device.revokedAt) {
      throw new ApiError(404, 'Session not found', 'SESSION_NOT_FOUND');
    }

    device.revokedAt = new Date();
    device.pushToken = null;
    await device.save();
    await jwtService.revokeAllDeviceTokens(device._id);

    logger.info('Session revoked', {
      userId: String(userId),
      deviceId: String(deviceIdToRevoke),
      revokedByDeviceId: String(currentDeviceId),
    });

    return {
      revokedDeviceId: String(deviceIdToRevoke),
      isCurrentDevice: String(deviceIdToRevoke) === String(currentDeviceId),
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('revokeSession failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to revoke session', 'SESSION_REVOKE_FAILED');
  }
}

async function completeOnboardingProfile(userId, { displayName, aboutText, avatarColor }) {
  try {
    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }

    const name = String(displayName || '').trim();
    if (!name || name.length > 25) {
      throw new ApiError(400, 'Display name must be 1–25 characters', 'INVALID_DISPLAY_NAME');
    }

    user.displayName = name;
    if (typeof aboutText === 'string') {
      user.aboutText = aboutText.trim().slice(0, 140) || user.aboutText;
    }
    if (typeof avatarColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(avatarColor)) {
      user.avatarColor = avatarColor;
    }
    user.onboardingCompletedAt = new Date();
    await user.save();

    logger.info('Onboarding profile completed', { userId: String(userId) });
    return user.toMeJSON();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('completeOnboardingProfile failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to complete profile', 'PROFILE_SETUP_FAILED');
  }
}

module.exports = {
  requestOtp,
  verifyOtpAndCreateSession,
  refreshAccessToken,
  listSessions,
  revokeSession,
  completeOnboardingProfile,
};
