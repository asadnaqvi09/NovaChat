require('dotenv').config();

const DEV_PLACEHOLDER_ACCESS = 'dev_access_secret_change_me_now';
const DEV_PLACEHOLDER_REFRESH = 'dev_refresh_secret_change_me_now';
const ENV_PLACEHOLDER_ACCESS = 'change_me_access_secret_min_32_chars';
const ENV_PLACEHOLDER_REFRESH = 'change_me_refresh_secret_min_32_chars';

function resolveJwtSecret(value, placeholders, name) {
  const secret = value || placeholders[0];
  const isPlaceholder = placeholders.includes(secret) || secret.length < 32;

  if (process.env.NODE_ENV === 'production' && isPlaceholder) {
    console.error(`[novachat] Missing or insecure ${name}. Set a strong secret (≥32 chars) in .env`);
    throw new Error(`Invalid ${name} for production`);
  }

  if (isPlaceholder) {
    console.warn(`[novachat] ${name} is a development placeholder — replace before production`);
  }

  return { secret, isPlaceholder };
}

const jwtAccess = resolveJwtSecret(
  process.env.JWT_ACCESS_SECRET,
  [DEV_PLACEHOLDER_ACCESS, ENV_PLACEHOLDER_ACCESS],
  'JWT_ACCESS_SECRET',
);
const jwtRefresh = resolveJwtSecret(
  process.env.JWT_REFRESH_SECRET,
  [DEV_PLACEHOLDER_REFRESH, ENV_PLACEHOLDER_REFRESH],
  'JWT_REFRESH_SECRET',
);

const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/novachat',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  jwt: {
    accessSecret: jwtAccess.secret,
    refreshSecret: jwtRefresh.secret,
    accessTtl: process.env.JWT_ACCESS_TTL || '15m',
    refreshTtl: process.env.JWT_REFRESH_TTL || '30d',
    usingPlaceholders: jwtAccess.isPlaceholder || jwtRefresh.isPlaceholder,
  },
  otp: {
    ttlSeconds: Number(process.env.OTP_TTL_SECONDS) || 300,
    salt: process.env.OTP_SALT || 'novachat_dev_otp_salt_change_me',
    maxPerPhoneWindow: Number(process.env.OTP_MAX_PER_PHONE) || 3,
    phoneWindowSeconds: Number(process.env.OTP_PHONE_WINDOW_SECONDS) || 600,
    maxPerIpHour: Number(process.env.OTP_MAX_PER_IP_HOUR) || 10,
    maxVerifyAttempts: Number(process.env.OTP_MAX_VERIFY_ATTEMPTS) || 5,
  },
  corsOrigin: process.env.CORS_ORIGIN || '*',
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID || '',
    authToken: process.env.TWILIO_AUTH_TOKEN || '',
    fromNumber: process.env.TWILIO_FROM_NUMBER || '',
  },
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID || '',
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL || '',
    privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
  },
  turn: {
    urls: process.env.TURN_URLS || '',
    secret: process.env.TURN_SECRET || '',
    ttlSeconds: Number(process.env.TURN_TTL_SECONDS) || 86400,
  },
  e2e: {
    enabled: process.env.E2E_ENABLED === 'true',
    plaintextDev: process.env.PLAINTEXT_DEV !== 'false',
  },
  logLevel: process.env.LOG_LEVEL || 'info',
};

module.exports = config;
