const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');
const ApiError = require('./ApiError');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseTtlToMs(ttl) {
  if (typeof ttl === 'number') return ttl;
  const match = String(ttl).match(/^(\d+)([smhd])$/i);
  if (!match) return 15 * 60 * 1000;
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return value * (multipliers[unit] || 60_000);
}

function issueAccessToken({ userId, deviceId }) {
  return jwt.sign(
    { sub: userId, deviceId, typ: 'access' },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessTtl },
  );
}

function issueRefreshToken({ userId, deviceId }) {
  const token = jwt.sign(
    { sub: userId, deviceId, typ: 'refresh', jti: crypto.randomUUID() },
    config.jwt.refreshSecret,
    { expiresIn: config.jwt.refreshTtl },
  );
  return {
    token,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + parseTtlToMs(config.jwt.refreshTtl)),
  };
}

function verifyAccessToken(token) {
  try {
    const payload = jwt.verify(token, config.jwt.accessSecret);
    if (payload.typ && payload.typ !== 'access') {
      throw new ApiError(401, 'Invalid access token', 'INVALID_TOKEN');
    }
    return {
      userId: payload.sub,
      deviceId: payload.deviceId,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(401, 'Invalid or expired access token', 'INVALID_TOKEN');
  }
}

function verifyRefreshToken(token) {
  try {
    const payload = jwt.verify(token, config.jwt.refreshSecret);
    if (payload.typ && payload.typ !== 'refresh') {
      throw new ApiError(401, 'Invalid refresh token', 'INVALID_REFRESH');
    }
    return {
      userId: payload.sub,
      deviceId: payload.deviceId,
      jti: payload.jti,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(401, 'Invalid or expired refresh token', 'INVALID_REFRESH');
  }
}

module.exports = {
  hashToken,
  parseTtlToMs,
  issueAccessToken,
  issueRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
};
