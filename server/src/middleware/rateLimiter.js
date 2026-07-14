const rateLimit = require('express-rate-limit');
const { getRedis } = require('../config/redis');
const logger = require('../utils/logger');

class HybridRateLimitStore {
  constructor({ prefix = 'rl:', windowMs }) {
    this.prefix = prefix;
    this.windowMs = windowMs;
    this.memory = new Map();
  }

  #memoryIncrement(key) {
    const now = Date.now();
    const entry = this.memory.get(key);
    if (!entry || entry.resetTime <= now) {
      const resetTime = now + this.windowMs;
      this.memory.set(key, { totalHits: 1, resetTime });
      return { totalHits: 1, resetTime: new Date(resetTime) };
    }
    entry.totalHits += 1;
    return { totalHits: entry.totalHits, resetTime: new Date(entry.resetTime) };
  }

  async #client() {
    try {
      const client = getRedis();
      if (client.status === 'wait') {
        await client.connect();
      }
      if (client.status !== 'ready') return null;
      return client;
    } catch {
      return null;
    }
  }

  async increment(key) {
    const client = await this.#client();
    if (!client) {
      return this.#memoryIncrement(key);
    }

    const redisKey = `${this.prefix}${key}`;
    try {
      const hits = await client.incr(redisKey);
      if (hits === 1) {
        await client.pexpire(redisKey, this.windowMs);
      }
      const ttl = await client.pttl(redisKey);
      return {
        totalHits: hits,
        resetTime: new Date(Date.now() + Math.max(ttl, 0)),
      };
    } catch (error) {
      logger.debug('Redis rate limit increment failed', { message: error.message });
      return this.#memoryIncrement(key);
    }
  }

  async decrement(key) {
    const client = await this.#client();
    if (!client) {
      const entry = this.memory.get(key);
      if (entry && entry.totalHits > 0) entry.totalHits -= 1;
      return;
    }
    try {
      await client.decr(`${this.prefix}${key}`);
    } catch {
      /* ignore */
    }
  }

  async resetKey(key) {
    this.memory.delete(key);
    const client = await this.#client();
    if (!client) return;
    try {
      await client.del(`${this.prefix}${key}`);
    } catch {
      /* ignore */
    }
  }
}

function buildLimiter({ windowMs, max, code, message, prefix, skip }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    store: new HybridRateLimitStore({ prefix, windowMs }),
    skip,
    message: {
      success: false,
      data: null,
      error: { message, code },
    },
  });
}

const globalLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_GLOBAL_MAX) || 300,
  code: 'RATE_LIMIT',
  message: 'Too many requests',
  prefix: 'rl:global:',
  skip: (req) => req.path === '/health' || req.originalUrl === '/health',
});

const otpLimiter = buildLimiter({
  windowMs: 10 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_OTP_MAX) || 10,
  code: 'OTP_RATE_LIMIT',
  message: 'OTP rate limit exceeded',
  prefix: 'rl:otp:',
});

const authRefreshLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_REFRESH_MAX) || 60,
  code: 'REFRESH_RATE_LIMIT',
  message: 'Too many token refresh attempts',
  prefix: 'rl:refresh:',
});

const messageBurstLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MESSAGE_MAX) || 60,
  code: 'MESSAGE_RATE_LIMIT',
  message: 'Message send rate limit exceeded',
  prefix: 'rl:msg:',
});

const mediaUploadLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MEDIA_MAX) || 40,
  code: 'MEDIA_RATE_LIMIT',
  message: 'Media upload rate limit exceeded',
  prefix: 'rl:media:',
});

module.exports = {
  globalLimiter,
  otpLimiter,
  authRefreshLimiter,
  messageBurstLimiter,
  mediaUploadLimiter,
  HybridRateLimitStore,
};
