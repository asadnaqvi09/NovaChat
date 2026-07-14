const RefreshToken = require('../../models/RefreshToken');
const Device = require('../../models/Device');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const {
  issueAccessToken,
  issueRefreshToken,
  verifyRefreshToken,
  hashToken,
} = require('../../utils/tokens');

async function createTokenPair({ userId, deviceId }) {
  try {
    const accessToken = issueAccessToken({ userId: String(userId), deviceId: String(deviceId) });
    const refresh = issueRefreshToken({ userId: String(userId), deviceId: String(deviceId) });

    await RefreshToken.create({
      userId,
      deviceId,
      tokenHash: refresh.tokenHash,
      expiresAt: refresh.expiresAt,
    });

    return {
      accessToken,
      refreshToken: refresh.token,
      expiresAt: refresh.expiresAt,
    };
  } catch (error) {
    logger.error('createTokenPair failed', { message: error.message, userId, deviceId });
    throw new ApiError(500, 'Failed to issue session tokens', 'TOKEN_ISSUE_FAILED');
  }
}

async function rotateRefreshToken(rawRefreshToken) {
  try {
    const payload = verifyRefreshToken(rawRefreshToken);
    const tokenHash = hashToken(rawRefreshToken);

    const existing = await RefreshToken.findOne({ tokenHash });
    if (!existing) {
      throw new ApiError(401, 'Refresh token not recognized', 'INVALID_REFRESH');
    }

    if (existing.revokedAt) {
      logger.warn('Refresh token reuse detected — revoking device session', {
        userId: payload.userId,
        deviceId: payload.deviceId,
      });
      await revokeAllDeviceTokens(existing.deviceId);
      await Device.findByIdAndUpdate(existing.deviceId, { revokedAt: new Date() });
      throw new ApiError(401, 'Session revoked due to token reuse', 'REFRESH_REUSE');
    }

    if (existing.expiresAt.getTime() < Date.now()) {
      throw new ApiError(401, 'Refresh token expired', 'REFRESH_EXPIRED');
    }

    const next = issueRefreshToken({
      userId: payload.userId,
      deviceId: payload.deviceId,
    });
    const accessToken = issueAccessToken({
      userId: payload.userId,
      deviceId: payload.deviceId,
    });

    existing.revokedAt = new Date();
    existing.replacedByTokenHash = next.tokenHash;
    await existing.save();

    await RefreshToken.create({
      userId: existing.userId,
      deviceId: existing.deviceId,
      tokenHash: next.tokenHash,
      expiresAt: next.expiresAt,
    });

    await Device.findByIdAndUpdate(existing.deviceId, { lastActiveAt: new Date() });

    return {
      accessToken,
      refreshToken: next.token,
      userId: payload.userId,
      deviceId: payload.deviceId,
      expiresAt: next.expiresAt,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('rotateRefreshToken failed', { message: error.message });
    throw new ApiError(401, 'Unable to refresh session', 'REFRESH_FAILED');
  }
}

async function revokeAllDeviceTokens(deviceId) {
  await RefreshToken.updateMany(
    { deviceId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

async function revokeRefreshToken(rawRefreshToken) {
  const tokenHash = hashToken(rawRefreshToken);
  await RefreshToken.updateOne({ tokenHash, revokedAt: null }, { $set: { revokedAt: new Date() } });
}

module.exports = {
  createTokenPair,
  rotateRefreshToken,
  revokeAllDeviceTokens,
  revokeRefreshToken,
};
