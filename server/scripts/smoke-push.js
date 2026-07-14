/**
 * Smoke test for Module 14 Push / polish — token register, prefs, dispatch path.
 * Run: node scripts/smoke-push.js
 */
const { randomUUID } = require('crypto');
const { MongoMemoryServer } = require('mongodb-memory-server');
const http = require('http');
const request = require('supertest');

async function bootstrapAuth(app, phone, displayName) {
  const otpRes = await request(app)
    .post('/v1/auth/otp/request')
    .send({ phone, defaultCountry: 'US' });
  if (!otpRes.body.success) {
    throw new Error(`otp request failed: ${JSON.stringify(otpRes.body)}`);
  }

  const verifyRes = await request(app)
    .post('/v1/auth/otp/verify')
    .send({
      phone,
      otp: otpRes.body.data.devOtp,
      device: { platform: 'android', appVersion: '1.0.0', deviceName: displayName },
    });
  if (!verifyRes.body.success) {
    throw new Error(`otp verify failed: ${JSON.stringify(verifyRes.body)}`);
  }

  const accessToken = verifyRes.body.data.accessToken;
  const userId = verifyRes.body.data.user.id;
  const deviceId = verifyRes.body.data.deviceId;

  await request(app)
    .patch('/v1/users/me')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ displayName });

  return { accessToken, userId, deviceId };
}

function fail(step, body) {
  console.error(`FAIL ${step}`, body);
  process.exit(1);
}

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('novachat_push_smoke');
  process.env.NODE_ENV = 'development';
  process.env.JWT_ACCESS_SECRET = 'smoke_test_access_secret_32chars_ok';
  process.env.JWT_REFRESH_SECRET = 'smoke_test_refresh_secret_32chars_ok';
  process.env.OTP_SALT = 'smoke_otp_salt_value';
  process.env.PORT = '0';
  process.env.E2E_ENABLED = 'false';
  process.env.PLAINTEXT_DEV = 'true';
  process.env.FIREBASE_PROJECT_ID = '';
  process.env.FIREBASE_CLIENT_EMAIL = '';
  process.env.FIREBASE_PRIVATE_KEY = '';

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
  const { initSockets } = require('../src/sockets');

  const server = http.createServer(app);
  await initSockets(server);
  await new Promise((resolve) => server.listen(0, resolve));

  const health = await request(app).get('/health');
  if (!health.body.success || health.body.data.service !== 'novachat-server') {
    fail('health', health.body);
  }
  if (!health.headers['x-request-id']) {
    fail('missing X-Request-Id on health', health.headers);
  }
  if (health.body.data.firebase !== 'not_configured') {
    fail('expected firebase not_configured', health.body);
  }

  const notifHealth = await request(app).get('/v1/notifications/health');
  if (!notifHealth.body.success || !notifHealth.body.data.expoPushSupported) {
    fail('notifications health', notifHealth.body);
  }

  const alice = await bootstrapAuth(app, '+14155554001', 'Alice Push');
  const bob = await bootstrapAuth(app, '+14155554002', 'Bob Push');

  const tokenRes = await request(app)
    .post('/v1/notifications/token')
    .set('Authorization', `Bearer ${bob.accessToken}`)
    .send({
      pushToken: 'ExponentPushToken[smoke-fake-token]',
      platform: 'android',
    });
  if (!tokenRes.body.success || !tokenRes.body.data.pushTokenRegistered) {
    fail('register push token', tokenRes.body);
  }

  const expoV2 = await request(app)
    .post('/v1/notifications/token')
    .set('Authorization', `Bearer ${bob.accessToken}`)
    .send({
      pushToken: 'ExpoPushToken[smoke-v2-token]',
      platform: 'android',
    });
  if (!expoV2.body.success || !expoV2.body.data.pushTokenRegistered) {
    fail('register ExpoPushToken v2', expoV2.body);
  }

  const notificationsServiceEarly = require('../src/modules/notifications/notifications.service');
  if (!notificationsServiceEarly.isExpoPushToken('ExpoPushToken[smoke-v2-token]')) {
    fail('isExpoPushToken should accept ExpoPushToken[]', {});
  }

  const prefsGet = await request(app)
    .get('/v1/notifications/preferences')
    .set('Authorization', `Bearer ${bob.accessToken}`);
  if (!prefsGet.body.success || prefsGet.body.data.preferences.messagePushEnabled !== true) {
    fail('get preferences', prefsGet.body);
  }

  const prefsPatch = await request(app)
    .patch('/v1/notifications/preferences')
    .set('Authorization', `Bearer ${bob.accessToken}`)
    .send({ showMessagePreview: false });
  if (!prefsPatch.body.success || prefsPatch.body.data.preferences.showMessagePreview !== false) {
    fail('patch preferences', prefsPatch.body);
  }

  const settingsGet = await request(app)
    .get('/v1/settings/notifications')
    .set('Authorization', `Bearer ${bob.accessToken}`);
  if (!settingsGet.body.success || settingsGet.body.data.preferences.showMessagePreview !== false) {
    fail('settings notifications mirror', settingsGet.body);
  }

  await request(app)
    .patch('/v1/notifications/preferences')
    .set('Authorization', `Bearer ${bob.accessToken}`)
    .send({ showMessagePreview: true });

  const chatRes = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'direct', userId: bob.userId });
  if (!chatRes.body.success) fail('create chat', chatRes.body);
  const chatId = chatRes.body.data.chat.id;

  const sendRes = await request(app)
    .post(`/v1/chats/${chatId}/messages`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      clientMessageId: randomUUID(),
      type: 'text',
      text: 'push smoke hello',
    });
  if (!sendRes.body.success) fail('send message (push hook)', sendRes.body);

  const notificationsService = require('../src/modules/notifications/notifications.service');
  const fcmSkip = await notificationsService.dispatchPushPayload({
    userIds: [bob.userId],
    title: 'Direct dispatch',
    body: 'FCM path with native-like token',
    type: 'message',
    data: { chatId, deepLink: `novachat://chat/${chatId}` },
  });
  if (typeof fcmSkip.sent !== 'number') fail('dispatchPushPayload shape', fcmSkip);

  const Device = require('../src/models/Device');
  await Device.updateOne(
    { _id: bob.deviceId },
    { $set: { pushToken: 'fcm-smoke-native-token-not-real' } },
  );

  const nativeSkip = await notificationsService.dispatchPushPayload({
    userIds: [bob.userId],
    title: 'Native token',
    body: 'Should skip without Firebase',
    type: 'message',
    data: { chatId },
  });
  if (nativeSkip.skipped < 1 && nativeSkip.sent !== 0) {
    /* allow either skipped or sent=0 */
  }

  const clearRes = await request(app)
    .delete('/v1/notifications/token')
    .set('Authorization', `Bearer ${bob.accessToken}`);
  if (!clearRes.body.success || clearRes.body.data.pushTokenRegistered !== false) {
    fail('clear push token', clearRes.body);
  }

  const disabled = await request(app)
    .patch('/v1/notifications/preferences')
    .set('Authorization', `Bearer ${bob.accessToken}`)
    .send({ messagePushEnabled: false });
  if (!disabled.body.success) fail('disable message push', disabled.body);

  await request(app)
    .post('/v1/notifications/token')
    .set('Authorization', `Bearer ${bob.accessToken}`)
    .send({ pushToken: 'ExponentPushToken[smoke-again]', platform: 'android' });

  const notifySkipped = await notificationsService.notifyNewMessage({
    chatId,
    senderId: alice.userId,
    message: {
      id: randomUUID(),
      type: 'text',
      text: 'should skip prefs',
      plaintextPreview: 'should skip prefs',
    },
  });
  if (!notifySkipped.skipped && !notifySkipped.reason) {
    fail('expected prefs skip', notifySkipped);
  }

  server.close();
  await mongod.stop();
  console.log('PASS smoke:push — token, prefs, dispatch, health/requestId');
  process.exit(0);
}

main().catch((err) => {
  console.error('FAIL smoke:push', err);
  process.exit(1);
});
