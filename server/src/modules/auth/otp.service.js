const config = require('../../config');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const { generateOtpCode, hashOtp, compareOtp } = require('../../utils/otp');
const { getRedis } = require('../../config/redis');
const { sendOtpSms } = require('../../config/sms');
const { maskPhoneNumber } = require('../../utils/phone');

const OTP_KEY = (phone) => `otp:code:${phone}`;
const OTP_ATTEMPTS_KEY = (phone) => `otp:attempts:${phone}`;
const OTP_PHONE_RL_KEY = (phone) => `otp:rl:phone:${phone}`;
const OTP_IP_RL_KEY = (ip) => `otp:rl:ip:${ip}`;

const memoryStore = new Map();
let cachedStoreType = null;

function memoryGet(key) {
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (entry.expiresAt && entry.expiresAt < Date.now()) {
    memoryStore.delete(key);
    return null;
  }
  return entry.value;
}

function memorySet(key, value, ttlSeconds) {
  memoryStore.set(key, {
    value,
    expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
  });
}

function memoryDel(key) {
  memoryStore.delete(key);
}

function memoryIncr(key, ttlSeconds) {
  const current = Number(memoryGet(key) || 0) + 1;
  const existing = memoryStore.get(key);
  const expiresAt =
    existing?.expiresAt || (ttlSeconds ? Date.now() + ttlSeconds * 1000 : null);
  memoryStore.set(key, { value: String(current), expiresAt });
  return current;
}

async function probeRedis(redis) {
  const connectPromise = (async () => {
    if (redis.status === 'wait') {
      await redis.connect();
    }
    if (redis.status === 'end' || redis.status === 'close') {
      throw new Error('Redis connection closed');
    }
    await redis.ping();
  })();

  const timeoutPromise = new Promise((_, reject) => {
    setTimeout(() => reject(new Error('Redis probe timeout')), 1500);
  });

  await Promise.race([connectPromise, timeoutPromise]);
}

async function getOtpStore() {
  if (cachedStoreType === 'memory') {
    return { type: 'memory' };
  }
  if (cachedStoreType === 'redis') {
    return { type: 'redis', redis: getRedis() };
  }

  try {
    const redis = getRedis();
    await probeRedis(redis);
    cachedStoreType = 'redis';
    return { type: 'redis', redis };
  } catch (error) {
    if (config.env === 'production') {
      logger.error('Redis required for OTP but unavailable', { message: error.message });
      throw new ApiError(503, 'Authentication service temporarily unavailable', 'REDIS_UNAVAILABLE');
    }
    cachedStoreType = 'memory';
    logger.warn('Redis unavailable — using in-memory OTP store (development only)', {
      message: error.message,
    });
    return { type: 'memory' };
  }
}

async function enforceOtpRateLimits(phoneE164, ip, store) {
  const phoneKey = OTP_PHONE_RL_KEY(phoneE164);
  const ipKey = OTP_IP_RL_KEY(ip || 'unknown');

  if (store.type === 'memory') {
    const phoneCount = Number(memoryGet(phoneKey) || 0);
    if (phoneCount >= config.otp.maxPerPhoneWindow) {
      throw new ApiError(
        429,
        'Too many OTP requests for this number. Try again later.',
        'OTP_PHONE_RATE_LIMIT',
      );
    }
    const ipCount = Number(memoryGet(ipKey) || 0);
    if (ipCount >= config.otp.maxPerIpHour) {
      throw new ApiError(429, 'Too many OTP requests from this network.', 'OTP_IP_RATE_LIMIT');
    }
    memoryIncr(phoneKey, config.otp.phoneWindowSeconds);
    memoryIncr(ipKey, 3600);
    return;
  }

  const { redis } = store;
  const phoneCount = Number((await redis.get(phoneKey)) || 0);
  if (phoneCount >= config.otp.maxPerPhoneWindow) {
    throw new ApiError(
      429,
      'Too many OTP requests for this number. Try again later.',
      'OTP_PHONE_RATE_LIMIT',
    );
  }

  const ipCount = Number((await redis.get(ipKey)) || 0);
  if (ipCount >= config.otp.maxPerIpHour) {
    throw new ApiError(429, 'Too many OTP requests from this network.', 'OTP_IP_RATE_LIMIT');
  }

  const phoneTtl = await redis.ttl(phoneKey);
  const ipTtl = await redis.ttl(ipKey);
  const multi = redis.multi();
  multi.incr(phoneKey);
  if (phoneTtl < 0) multi.expire(phoneKey, config.otp.phoneWindowSeconds);
  multi.incr(ipKey);
  if (ipTtl < 0) multi.expire(ipKey, 3600);
  await multi.exec();
}

async function requestOtp(phoneE164, ip) {
  try {
    const store = await getOtpStore();
    await enforceOtpRateLimits(phoneE164, ip, store);

    const otpCode = generateOtpCode(6);
    const otpHash = hashOtp(otpCode);

    if (store.type === 'memory') {
      memorySet(OTP_KEY(phoneE164), otpHash, config.otp.ttlSeconds);
      memoryDel(OTP_ATTEMPTS_KEY(phoneE164));
    } else {
      await store.redis.set(OTP_KEY(phoneE164), otpHash, 'EX', config.otp.ttlSeconds);
      await store.redis.del(OTP_ATTEMPTS_KEY(phoneE164));
    }

    const delivery = await sendOtpSms(phoneE164, otpCode);

    logger.info('OTP requested', {
      phone: maskPhoneNumber(phoneE164),
      channel: delivery.channel,
      ttlSeconds: config.otp.ttlSeconds,
    });

    const result = {
      phone: phoneE164,
      expiresInSeconds: config.otp.ttlSeconds,
      channel: delivery.channel,
    };

    if (!delivery.delivered && config.env !== 'production') {
      result.devOtp = otpCode;
    }

    return result;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('requestOtp failed', { message: error.message });
    throw new ApiError(500, 'Failed to request OTP', 'OTP_REQUEST_FAILED');
  }
}

async function verifyOtp(phoneE164, otpCode) {
  try {
    const store = await getOtpStore();
    const codeKey = OTP_KEY(phoneE164);
    const attemptsKey = OTP_ATTEMPTS_KEY(phoneE164);

    const storedHash =
      store.type === 'memory' ? memoryGet(codeKey) : await store.redis.get(codeKey);

    if (!storedHash) {
      throw new ApiError(400, 'OTP expired or not found. Request a new code.', 'OTP_EXPIRED');
    }

    const attempts =
      store.type === 'memory'
        ? Number(memoryGet(attemptsKey) || 0)
        : Number((await store.redis.get(attemptsKey)) || 0);

    if (attempts >= config.otp.maxVerifyAttempts) {
      if (store.type === 'memory') memoryDel(codeKey);
      else await store.redis.del(codeKey);
      throw new ApiError(429, 'Too many invalid attempts. Request a new code.', 'OTP_ATTEMPTS_EXCEEDED');
    }

    if (!compareOtp(otpCode, storedHash)) {
      if (store.type === 'memory') {
        memoryIncr(attemptsKey, config.otp.ttlSeconds);
      } else {
        await store.redis.incr(attemptsKey);
        await store.redis.expire(attemptsKey, config.otp.ttlSeconds);
      }
      throw new ApiError(400, 'Incorrect verification code', 'OTP_INVALID');
    }

    if (store.type === 'memory') {
      memoryDel(codeKey);
      memoryDel(attemptsKey);
    } else {
      await store.redis.del(codeKey);
      await store.redis.del(attemptsKey);
    }

    logger.info('OTP verified', { phone: maskPhoneNumber(phoneE164) });
    return true;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('verifyOtp failed', { message: error.message });
    throw new ApiError(500, 'Failed to verify OTP', 'OTP_VERIFY_FAILED');
  }
}

module.exports = { requestOtp, verifyOtp };
