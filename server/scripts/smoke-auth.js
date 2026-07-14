/**
 * Smoke test for Module 1 Auth — uses mongodb-memory-server.
 * Run: node scripts/smoke-auth.js
 */
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const request = require('supertest');

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('novachat_auth_smoke');
  process.env.NODE_ENV = 'development';
  process.env.JWT_ACCESS_SECRET = 'smoke_test_access_secret_32chars_ok';
  process.env.JWT_REFRESH_SECRET = 'smoke_test_refresh_secret_32chars_ok';
  process.env.OTP_SALT = 'smoke_otp_salt_value';

  // Clear cached config if any
  Object.keys(require.cache).forEach((key) => {
    if (key.includes('novachat') || key.includes('NovaChat')) {
      // keep node_modules
    }
  });

  // Re-require after env set — config reads env at load
  delete require.cache[require.resolve('../src/config')];
  delete require.cache[require.resolve('../src/app')];

  const { connectDatabase } = require('../src/config/db');
  await connectDatabase();

  const app = require('../src/app');

  const phone = '+14155550182';

  console.log('1) POST /v1/auth/otp/request');
  const reqRes = await request(app)
    .post('/v1/auth/otp/request')
    .send({ phone, defaultCountry: 'US' });

  if (!reqRes.body.success || !reqRes.body.data?.devOtp) {
    console.error('OTP request failed', reqRes.status, reqRes.body);
    process.exit(1);
  }
  const { devOtp } = reqRes.body.data;
  console.log('   ok — got devOtp');

  console.log('2) POST /v1/auth/otp/verify');
  const verifyRes = await request(app)
    .post('/v1/auth/otp/verify')
    .send({
      phone,
      otp: devOtp,
      device: { platform: 'android', appVersion: '1.0.0', deviceName: 'Smoke Pixel' },
    });

  if (!verifyRes.body.success) {
    console.error('OTP verify failed', verifyRes.status, verifyRes.body);
    process.exit(1);
  }
  const { accessToken, refreshToken, deviceId, needsProfileSetup, user } = verifyRes.body.data;
  console.log('   ok — session created', { userId: user.id, deviceId, needsProfileSetup });

  console.log('3) POST /v1/auth/onboarding/profile');
  const profileRes = await request(app)
    .post('/v1/auth/onboarding/profile')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ displayName: 'Smoke Tester', aboutText: 'Hello NovaChat', avatarColor: '#22C55E' });

  if (!profileRes.body.success) {
    console.error('Profile failed', profileRes.status, profileRes.body);
    process.exit(1);
  }
  console.log('   ok — profile', profileRes.body.data.user.displayName);

  console.log('4) GET /v1/auth/sessions');
  const sessionsRes = await request(app)
    .get('/v1/auth/sessions')
    .set('Authorization', `Bearer ${accessToken}`);

  if (!sessionsRes.body.success || !sessionsRes.body.data.sessions?.length) {
    console.error('Sessions failed', sessionsRes.status, sessionsRes.body);
    process.exit(1);
  }
  console.log('   ok — sessions', sessionsRes.body.data.sessions.length);

  console.log('5) POST /v1/auth/token/refresh');
  const refreshRes = await request(app)
    .post('/v1/auth/token/refresh')
    .send({ refreshToken });

  if (!refreshRes.body.success || !refreshRes.body.data.accessToken) {
    console.error('Refresh failed', refreshRes.status, refreshRes.body);
    process.exit(1);
  }
  console.log('   ok — refreshed');

  const newAccess = refreshRes.body.data.accessToken;

  console.log('6) DELETE /v1/auth/sessions/:deviceId');
  const revokeRes = await request(app)
    .delete(`/v1/auth/sessions/${deviceId}`)
    .set('Authorization', `Bearer ${newAccess}`);

  if (!revokeRes.body.success) {
    console.error('Revoke failed', revokeRes.status, revokeRes.body);
    process.exit(1);
  }
  console.log('   ok — revoked');

  await mongoose.disconnect();
  await mongod.stop();
  console.log('\nAuth smoke test PASSED');
}

main().catch(async (err) => {
  console.error(err);
  try {
    await mongoose.disconnect();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
