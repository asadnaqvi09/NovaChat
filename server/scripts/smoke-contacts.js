/**
 * Smoke test for Module 3 Contacts — uses mongodb-memory-server.
 * Run: node scripts/smoke-contacts.js
 */
const crypto = require('crypto');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const request = require('supertest');

function hashPhone(e164) {
  return crypto.createHash('sha256').update(e164).digest('hex');
}

async function bootstrapAuth(app, phone, deviceName) {
  const otpRes = await request(app)
    .post('/v1/auth/otp/request')
    .send({ phone, defaultCountry: 'US' });
  if (!otpRes.body.success) {
    throw new Error(`otp request failed for ${phone}: ${JSON.stringify(otpRes.body)}`);
  }

  const verifyRes = await request(app)
    .post('/v1/auth/otp/verify')
    .send({
      phone,
      otp: otpRes.body.data.devOtp,
      device: { platform: 'android', appVersion: '1.0.0', deviceName },
    });
  if (!verifyRes.body.success) {
    throw new Error(`otp verify failed for ${phone}: ${JSON.stringify(verifyRes.body)}`);
  }

  const accessToken = verifyRes.body.data.accessToken;
  const userId = verifyRes.body.data.user.id;

  await request(app)
    .patch('/v1/users/me')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ displayName: deviceName });

  return { accessToken, userId };
}

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('novachat_contacts_smoke');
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

  const ownerPhone = '+14155550101';
  const peerPhone = '+14155550102';
  const strangerPhone = '+14155550103';

  const owner = await bootstrapAuth(app, ownerPhone, 'Asad Owner');
  const peer = await bootstrapAuth(app, peerPhone, 'Sarah Chen');
  console.log('1) auth users ok', owner.userId, peer.userId);

  const emptyRes = await request(app)
    .get('/v1/contacts')
    .set('Authorization', `Bearer ${owner.accessToken}`);
  if (!emptyRes.body.success || emptyRes.body.data.contacts.length !== 0) {
    console.error('empty list failed', emptyRes.body);
    process.exit(1);
  }
  console.log('2) GET /contacts empty ok');

  const addRes = await request(app)
    .post('/v1/contacts')
    .set('Authorization', `Bearer ${owner.accessToken}`)
    .send({ phone: peerPhone, localName: 'Sarah', defaultCountry: 'US' });
  if (!addRes.body.success || !addRes.body.data.created) {
    console.error('POST /contacts failed', addRes.body);
    process.exit(1);
  }
  if (addRes.body.data.contact.contactUserId !== peer.userId) {
    console.error('contact user mismatch', addRes.body);
    process.exit(1);
  }
  console.log('3) POST /contacts manual ok');

  const selfRes = await request(app)
    .post('/v1/contacts')
    .set('Authorization', `Bearer ${owner.accessToken}`)
    .send({ phone: ownerPhone });
  if (selfRes.status !== 400 || selfRes.body?.error?.code !== 'CANNOT_ADD_SELF') {
    console.error('expected CANNOT_ADD_SELF', selfRes.status, selfRes.body);
    process.exit(1);
  }
  console.log('4) cannot add self ok');

  const missingRes = await request(app)
    .post('/v1/contacts')
    .set('Authorization', `Bearer ${owner.accessToken}`)
    .send({ phone: strangerPhone });
  if (missingRes.status !== 404 || missingRes.body?.error?.code !== 'CONTACT_NOT_ON_NOVACHAT') {
    console.error('expected CONTACT_NOT_ON_NOVACHAT', missingRes.status, missingRes.body);
    process.exit(1);
  }
  console.log('5) unknown phone ok');

  const listRes = await request(app)
    .get('/v1/contacts')
    .set('Authorization', `Bearer ${owner.accessToken}`);
  if (!listRes.body.success || listRes.body.data.contacts.length !== 1) {
    console.error('list after add failed', listRes.body);
    process.exit(1);
  }
  console.log('6) GET /contacts after add ok');

  const syncRes = await request(app)
    .post('/v1/contacts/sync')
    .set('Authorization', `Bearer ${owner.accessToken}`)
    .send({
      hashedNumbers: [
        hashPhone(peerPhone),
        hashPhone(strangerPhone),
        hashPhone('+14155550999'),
      ],
    });
  if (!syncRes.body.success || syncRes.body.data.matchedCount !== 1) {
    console.error('sync failed', syncRes.body);
    process.exit(1);
  }
  console.log('7) POST /contacts/sync ok', syncRes.body.data);

  const byIdRes = await request(app)
    .post('/v1/contacts')
    .set('Authorization', `Bearer ${peer.accessToken}`)
    .send({ contactUserId: owner.userId, localName: 'Asad', isFavorite: true });
  if (!byIdRes.body.success || !byIdRes.body.data.created) {
    console.error('add by contactUserId failed', byIdRes.body);
    process.exit(1);
  }
  console.log('8) POST /contacts by contactUserId ok');

  await mongoose.disconnect();
  await mongod.stop();
  console.log('\nContacts smoke test PASSED');
}

main().catch(async (err) => {
  console.error(err);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
