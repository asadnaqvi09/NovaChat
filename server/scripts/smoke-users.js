/**
 * Smoke test for Module 2 Users — uses mongodb-memory-server.
 * Run: node scripts/smoke-users.js
 */
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const request = require('supertest');

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('novachat_users_smoke');
  process.env.NODE_ENV = 'development';
  process.env.JWT_ACCESS_SECRET = 'smoke_test_access_secret_32chars_ok';
  process.env.JWT_REFRESH_SECRET = 'smoke_test_refresh_secret_32chars_ok';
  process.env.OTP_SALT = 'smoke_otp_salt_value';
  process.env.CLOUDINARY_CLOUD_NAME = '';
  process.env.CLOUDINARY_API_KEY = '';
  process.env.CLOUDINARY_API_SECRET = '';

  Object.keys(require.cache).forEach((key) => {
    if (key.includes(`${require('path').sep}src${require('path').sep}`)) {
      delete require.cache[key];
    }
  });

  delete require.cache[require.resolve('../src/config')];
  delete require.cache[require.resolve('../src/app')];

  const { connectDatabase } = require('../src/config/db');
  await connectDatabase();
  const app = require('../src/app');

  const phone = '+14155550199';

  const otpRes = await request(app)
    .post('/v1/auth/otp/request')
    .send({ phone, defaultCountry: 'US' });
  if (!otpRes.body.success) {
    console.error('otp request failed', otpRes.body);
    process.exit(1);
  }

  const verifyRes = await request(app)
    .post('/v1/auth/otp/verify')
    .send({
      phone,
      otp: otpRes.body.data.devOtp,
      device: { platform: 'android', appVersion: '1.0.0', deviceName: 'Users Smoke' },
    });
  if (!verifyRes.body.success) {
    console.error('otp verify failed', verifyRes.body);
    process.exit(1);
  }

  const { accessToken, user: authUser } = verifyRes.body.data;
  console.log('1) auth ok', authUser.id);

  const patchRes = await request(app)
    .patch('/v1/users/me')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({
      displayName: 'Priya Shah',
      aboutText: 'Building NovaChat',
      avatarColor: '#2563EB',
      lastSeenVisible: false,
      readReceiptsEnabled: true,
    });
  if (!patchRes.body.success) {
    console.error('PATCH /me failed', patchRes.body);
    process.exit(1);
  }
  console.log('2) PATCH /me ok', patchRes.body.data.user.displayName);

  const getRes = await request(app)
    .get('/v1/users/me')
    .set('Authorization', `Bearer ${accessToken}`);
  if (!getRes.body.success || getRes.body.data.user.lastSeenVisible !== false) {
    console.error('GET /me failed', getRes.body);
    process.exit(1);
  }
  console.log('3) GET /me ok');

  const avatarRes = await request(app)
    .post('/v1/users/me/avatar')
    .set('Authorization', `Bearer ${accessToken}`);
  if (avatarRes.status !== 503 || avatarRes.body?.error?.code !== 'CLOUDINARY_NOT_CONFIGURED') {
    console.error('avatar URL expected CLOUDINARY_NOT_CONFIGURED', avatarRes.status, avatarRes.body);
    process.exit(1);
  }
  console.log('4) avatar upload URL correctly blocked without Cloudinary');

  const publicRes = await request(app)
    .get(`/v1/users/${authUser.id}`)
    .set('Authorization', `Bearer ${accessToken}`);
  if (!publicRes.body.success || !publicRes.body.data.user.phoneNumber) {
    console.error('self public profile should include private fields', publicRes.body);
    process.exit(1);
  }
  console.log('5) GET /users/:id (self) ok');

  await mongoose.disconnect();
  await mongod.stop();
  console.log('\nUsers smoke test PASSED');
}

main().catch(async (err) => {
  console.error(err);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
