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
  process.env.MONGODB_URI = mongod.getUri('novachat_search_smoke');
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

  const alice = await bootstrapAuth(app, '+14155550901', 'Alice Search');
  const bob = await bootstrapAuth(app, '+14155550902', 'Sarah Chen');
  console.log('1) auth users ok');

  const unauth = await request(app).get('/v1/search').query({ q: 'sarah' });
  if (unauth.status !== 401) {
    console.error('expected 401 without auth', unauth.body);
    process.exit(1);
  }
  console.log('2) unauthorized blocked ok');

  const validation = await request(app)
    .get('/v1/search')
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (validation.status !== 400 || validation.body.success !== false) {
    console.error('expected validation error', validation.body);
    process.exit(1);
  }
  console.log('3) missing q validated ok');

  const emptyHit = await request(app)
    .get('/v1/search')
    .query({ q: 'zzzz-no-match' })
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (
    !emptyHit.body.success ||
    emptyHit.body.data.contacts.length !== 0 ||
    emptyHit.body.data.chats.length !== 0
  ) {
    console.error('empty search failed', emptyHit.body);
    process.exit(1);
  }
  console.log('4) empty results ok');

  const contactRes = await request(app)
    .post('/v1/contacts')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ contactUserId: bob.userId, localName: 'Sarah Local' });
  if (!contactRes.body.success) {
    console.error('create contact failed', contactRes.body);
    process.exit(1);
  }

  const chatRes = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'direct', userId: bob.userId });
  if (!chatRes.body.success) {
    console.error('create chat failed', chatRes.body);
    process.exit(1);
  }

  const groupRes = await request(app)
    .post('/v1/groups')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ name: 'Team Nova', memberIds: [bob.userId] });
  if (!groupRes.body.success) {
    console.error('create group failed', groupRes.body);
    process.exit(1);
  }
  console.log('5) seed contact/chat/group ok');

  const byContact = await request(app)
    .get('/v1/search')
    .query({ q: 'Sarah' })
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (
    !byContact.body.success ||
    byContact.body.data.contacts.length < 1 ||
    byContact.body.data.chats.length < 1
  ) {
    console.error('search Sarah failed', byContact.body);
    process.exit(1);
  }
  console.log('6) search contacts + direct chats ok');

  const byGroup = await request(app)
    .get('/v1/search')
    .query({ q: 'Nova' })
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (
    !byGroup.body.success ||
    !byGroup.body.data.chats.some((c) => c.type === 'group')
  ) {
    console.error('search group failed', byGroup.body);
    process.exit(1);
  }
  console.log('7) search groups ok');

  console.log('SEARCH SMOKE PASSED');
  await mongoose.disconnect();
  await mongod.stop();
  process.exit(0);
}

main().catch(async (error) => {
  console.error('SEARCH SMOKE FAILED', error);
  try {
    await mongoose.disconnect();
  } catch (_) {}
  process.exit(1);
});
