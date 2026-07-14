/**
 * Smoke test for Module 10 Status.
 * Run: node scripts/smoke-status.js
 */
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

  await request(app)
    .patch('/v1/users/me')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ displayName });

  return { accessToken, userId, phone };
}

function fail(step, body) {
  console.error(`FAIL ${step}`, body);
  process.exit(1);
}

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('novachat_status_smoke');
  process.env.NODE_ENV = 'development';
  process.env.JWT_ACCESS_SECRET = 'smoke_test_access_secret_32chars_ok';
  process.env.JWT_REFRESH_SECRET = 'smoke_test_refresh_secret_32chars_ok';
  process.env.OTP_SALT = 'smoke_otp_salt_value';
  process.env.PORT = '0';
  process.env.CLOUDINARY_CLOUD_NAME = 'novachat_smoke_cloud';
  process.env.CLOUDINARY_API_KEY = 'smoke_cloudinary_api_key';
  process.env.CLOUDINARY_API_SECRET = 'smoke_cloudinary_api_secret_value';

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

  const alice = await bootstrapAuth(app, '+14155551001', 'Alice Status');
  const bob = await bootstrapAuth(app, '+14155551002', 'Bob Status');
  console.log('1) auth ok');

  await request(app)
    .post('/v1/contacts')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ phone: bob.phone, localName: 'Bob Status', defaultCountry: 'US' });

  await request(app)
    .post('/v1/contacts')
    .set('Authorization', `Bearer ${bob.accessToken}`)
    .send({ phone: alice.phone, localName: 'Alice Status', defaultCountry: 'US' });
  console.log('2) contacts linked');

  const createRes = await request(app)
    .post('/v1/status')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      type: 'text',
      text: 'Hello from Alice',
      backgroundColor: '#16A34A',
      privacy: 'contacts',
    });
  if (!createRes.body.success || createRes.body.data?.status?.type !== 'text') {
    fail('create text status', createRes.body);
  }
  const statusId = createRes.body.data.status.id;
  console.log('3) create text status ok', statusId);

  const feedBob = await request(app)
    .get('/v1/status/feed')
    .set('Authorization', `Bearer ${bob.accessToken}`);
  if (!feedBob.body.success) fail('bob feed', feedBob.body);
  const inRecent = (feedBob.body.data.recent || []).some(
    (g) => g.userId === alice.userId && g.items.some((i) => i.id === statusId),
  );
  if (!inRecent) fail('alice status not in bob recent', feedBob.body);
  console.log('4) feed shows recent status ok');

  const viewRes = await request(app)
    .post(`/v1/status/${statusId}/view`)
    .set('Authorization', `Bearer ${bob.accessToken}`);
  if (!viewRes.body.success || !viewRes.body.data?.viewed) {
    fail('mark viewed', viewRes.body);
  }
  console.log('5) mark viewed ok');

  const feedBob2 = await request(app)
    .get('/v1/status/feed')
    .set('Authorization', `Bearer ${bob.accessToken}`);
  const inViewed = (feedBob2.body.data.viewed || []).some(
    (g) => g.userId === alice.userId,
  );
  const stillRecent = (feedBob2.body.data.recent || []).some(
    (g) => g.userId === alice.userId && g.hasUnviewed,
  );
  if (!inViewed || stillRecent) {
    fail('status should move to viewed', feedBob2.body);
  }
  console.log('6) feed splits recent/viewed ok');

  const viewsRes = await request(app)
    .get(`/v1/status/${statusId}/views`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!viewsRes.body.success || viewsRes.body.data.viewCount < 1) {
    fail('list views', viewsRes.body);
  }
  console.log('7) views list ok');

  const bobViewsForbidden = await request(app)
    .get(`/v1/status/${statusId}/views`)
    .set('Authorization', `Bearer ${bob.accessToken}`);
  if (bobViewsForbidden.body.success) {
    fail('non-owner views should fail', bobViewsForbidden.body);
  }
  console.log('8) non-owner views forbidden ok');

  const uploadUrlRes = await request(app)
    .post('/v1/media/upload-url')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'image' });
  if (!uploadUrlRes.body.success) fail('media upload-url', uploadUrlRes.body);
  const upload = uploadUrlRes.body.data.upload;

  const confirmRes = await request(app)
    .post('/v1/media/confirm')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      type: 'image',
      publicId: upload.publicId,
      secureUrl: `https://res.cloudinary.com/demo/image/upload/${upload.publicId}.jpg`,
      mimeType: 'image/jpeg',
      bytes: 90000,
      width: 800,
      height: 1200,
    });
  if (!confirmRes.body.success) fail('media confirm', confirmRes.body);
  const mediaId = confirmRes.body.data.media.id;

  const imageStatus = await request(app)
    .post('/v1/status')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      type: 'image',
      mediaAttachmentId: mediaId,
      text: 'Sunset',
    });
  if (!imageStatus.body.success || imageStatus.body.data.status.type !== 'image') {
    fail('create image status', imageStatus.body);
  }
  console.log('9) image status ok', imageStatus.body.data.status.id);

  const userStatuses = await request(app)
    .get(`/v1/status/user/${alice.userId}`)
    .set('Authorization', `Bearer ${bob.accessToken}`);
  if (!userStatuses.body.success || userStatuses.body.data.statusGroup.items.length < 2) {
    fail('user statuses', userStatuses.body);
  }
  console.log('10) get user statuses ok');

  const deleteRes = await request(app)
    .delete(`/v1/status/${statusId}`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!deleteRes.body.success || !deleteRes.body.data?.deleted) {
    fail('delete status', deleteRes.body);
  }
  console.log('11) delete status ok');

  const statusService = require('../src/modules/status/status.service');
  const StatusUpdate = require('../src/models/StatusUpdate');
  await StatusUpdate.updateOne(
    { _id: imageStatus.body.data.status.id },
    { $set: { expiresAt: new Date(Date.now() - 1000) } },
  );
  const expiredCount = await statusService.expireDueStatuses();
  if (expiredCount < 1) fail('expire sweep', { expiredCount });
  console.log('12) expiry sweep ok', expiredCount);

  const mongoose = require('mongoose');
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongod.stop();
  console.log('SMOKE STATUS PASSED');
  process.exit(0);
}

main().catch((error) => {
  console.error('SMOKE STATUS FAILED', error);
  process.exit(1);
});
