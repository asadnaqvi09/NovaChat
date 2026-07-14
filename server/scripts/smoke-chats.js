/**
 * Smoke test for Module 4 Chats — uses mongodb-memory-server.
 * Run: node scripts/smoke-chats.js
 */
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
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

  return { accessToken, userId };
}

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('novachat_chats_smoke');
  process.env.NODE_ENV = 'development';
  process.env.JWT_ACCESS_SECRET = 'smoke_test_access_secret_32chars_ok';
  process.env.JWT_REFRESH_SECRET = 'smoke_test_refresh_secret_32chars_ok';
  process.env.OTP_SALT = 'smoke_otp_salt_value';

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

  const alice = await bootstrapAuth(app, '+14155550201', 'Alice Nova');
  const bob = await bootstrapAuth(app, '+14155550202', 'Bob Chen');
  const cara = await bootstrapAuth(app, '+14155550203', 'Cara Patel');
  console.log('1) auth users ok');

  const emptyRes = await request(app)
    .get('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!emptyRes.body.success || emptyRes.body.data.chats.length !== 0) {
    console.error('empty chats failed', emptyRes.body);
    process.exit(1);
  }
  console.log('2) GET /chats empty ok');

  const createRes = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'direct', userId: bob.userId });
  if (!createRes.body.success || !createRes.body.data.created) {
    console.error('create chat failed', createRes.body);
    process.exit(1);
  }
  const chatId = createRes.body.data.chat.id;
  console.log('3) POST /chats create ok', chatId);

  const idempotentRes = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'direct', userId: bob.userId });
  if (!idempotentRes.body.success || idempotentRes.body.data.created !== false) {
    console.error('idempotent create failed', idempotentRes.body);
    process.exit(1);
  }
  if (idempotentRes.body.data.chat.id !== chatId) {
    console.error('idempotent chat id mismatch', idempotentRes.body);
    process.exit(1);
  }
  console.log('4) POST /chats idempotent ok');

  const selfRes = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'direct', userId: alice.userId });
  if (selfRes.status !== 400 || selfRes.body?.error?.code !== 'CANNOT_CHAT_SELF') {
    console.error('expected CANNOT_CHAT_SELF', selfRes.status, selfRes.body);
    process.exit(1);
  }
  console.log('5) cannot chat self ok');

  const pinRes = await request(app)
    .patch(`/v1/chats/${chatId}/pin`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!pinRes.body.success || !pinRes.body.data.chat.membership.isPinned) {
    console.error('pin failed', pinRes.body);
    process.exit(1);
  }
  console.log('6) pin ok');

  const chat2 = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'direct', userId: cara.userId });
  const chat2Id = chat2.body.data.chat.id;

  const dave = await bootstrapAuth(app, '+14155550204', 'Dave Lee');
  const chat3 = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'direct', userId: dave.userId });
  const chat3Id = chat3.body.data.chat.id;

  await request(app)
    .patch(`/v1/chats/${chat2Id}/pin`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  await request(app)
    .patch(`/v1/chats/${chat3Id}/pin`)
    .set('Authorization', `Bearer ${alice.accessToken}`);

  const eve = await bootstrapAuth(app, '+14155550205', 'Eve Kim');
  const chat4 = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'direct', userId: eve.userId });
  const chat4Id = chat4.body.data.chat.id;

  const pinLimitRes = await request(app)
    .patch(`/v1/chats/${chat4Id}/pin`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (pinLimitRes.status !== 400 || pinLimitRes.body?.error?.code !== 'PIN_LIMIT_REACHED') {
    console.error('expected PIN_LIMIT_REACHED', pinLimitRes.status, pinLimitRes.body);
    process.exit(1);
  }
  console.log('7) pin limit ok');

  const muteRes = await request(app)
    .patch(`/v1/chats/${chatId}/mute`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ durationHours: 8 });
  if (!muteRes.body.success || !muteRes.body.data.chat.membership.isMuted) {
    console.error('mute failed', muteRes.body);
    process.exit(1);
  }
  console.log('8) mute ok');

  const archiveRes = await request(app)
    .patch(`/v1/chats/${chat4Id}/archive`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!archiveRes.body.success || !archiveRes.body.data.chat.membership.isArchived) {
    console.error('archive failed', archiveRes.body);
    process.exit(1);
  }
  console.log('9) archive ok');

  const activeRes = await request(app)
    .get('/v1/chats?filter=active')
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!activeRes.body.success || activeRes.body.data.chats.length !== 3) {
    console.error('active list unexpected', activeRes.body);
    process.exit(1);
  }
  console.log('10) active list ok', activeRes.body.data.chats.length);

  const archivedRes = await request(app)
    .get('/v1/chats?filter=archived')
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!archivedRes.body.success || archivedRes.body.data.chats.length !== 1) {
    console.error('archived list unexpected', archivedRes.body);
    process.exit(1);
  }
  console.log('11) archived list ok');

  const unarchiveRes = await request(app)
    .patch(`/v1/chats/${chat4Id}/unarchive`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!unarchiveRes.body.success || unarchiveRes.body.data.chat.membership.isArchived) {
    console.error('unarchive failed', unarchiveRes.body);
    process.exit(1);
  }
  console.log('12) unarchive ok');

  const getRes = await request(app)
    .get(`/v1/chats/${chatId}`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!getRes.body.success || getRes.body.data.chat.peer?.id !== bob.userId) {
    console.error('get chat failed', getRes.body);
    process.exit(1);
  }
  console.log('13) GET /chats/:id ok');

  await mongoose.disconnect();
  await mongod.stop();
  console.log('\nChats smoke test PASSED');
}

main().catch(async (err) => {
  console.error(err);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
