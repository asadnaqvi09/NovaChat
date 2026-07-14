/**
 * Smoke test for Module 13 E2E — key bundles + ciphertext path.
 * Run: node scripts/smoke-e2e.js
 */
const { randomUUID, randomBytes } = require('crypto');
const { MongoMemoryServer } = require('mongodb-memory-server');
const http = require('http');
const request = require('supertest');
const { io: ioClient } = require('socket.io-client');

function fakePublicKey() {
  return randomBytes(32).toString('base64');
}

function fakeSignature() {
  return randomBytes(64).toString('base64');
}

function buildBundle(otpCount = 3, keyIdStart = 1) {
  const oneTimePreKeys = [];
  for (let i = 0; i < otpCount; i += 1) {
    oneTimePreKeys.push({
      keyId: keyIdStart + i,
      publicKey: fakePublicKey(),
    });
  }
  return {
    identityKey: fakePublicKey(),
    signedPreKey: {
      keyId: 1,
      publicKey: fakePublicKey(),
      signature: fakeSignature(),
    },
    oneTimePreKeys,
    registrationId: 1000 + Math.floor(Math.random() * 1000),
  };
}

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

function connectSocket(url, token) {
  return new Promise((resolve, reject) => {
    const socket = ioClient(url, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
    });
    const timer = setTimeout(() => reject(new Error('socket connect timeout')), 8000);
    socket.on('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitForEvent(socket, event, predicate, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} timeout`)), timeoutMs);
    const handler = (payload) => {
      try {
        if (!predicate || predicate(payload)) {
          clearTimeout(timer);
          socket.off(event, handler);
          resolve(payload);
        }
      } catch {
        /* keep waiting */
      }
    };
    socket.on(event, handler);
  });
}

function fail(step, body) {
  console.error(`FAIL ${step}`, body);
  process.exit(1);
}

async function sendSocketMessage(socket, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('message:send timeout')), 8000);
    socket.emit('message:send', payload, (ack) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('novachat_e2e_smoke');
  process.env.NODE_ENV = 'development';
  process.env.JWT_ACCESS_SECRET = 'smoke_test_access_secret_32chars_ok';
  process.env.JWT_REFRESH_SECRET = 'smoke_test_refresh_secret_32chars_ok';
  process.env.OTP_SALT = 'smoke_otp_salt_value';
  process.env.PORT = '0';
  process.env.E2E_ENABLED = 'false';
  process.env.PLAINTEXT_DEV = 'true';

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
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const alice = await bootstrapAuth(app, '+14155553001', 'Alice E2E');
  const bob = await bootstrapAuth(app, '+14155553002', 'Bob E2E');

  const aliceBundle = buildBundle(3, 10);
  const bobBundle = buildBundle(3, 20);

  const uploadAlice = await request(app)
    .post('/v1/keys/bundle')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send(aliceBundle);
  if (!uploadAlice.body.success) fail('alice upload bundle', uploadAlice.body);
  if (uploadAlice.body.data.bundle.oneTimePreKeyCount !== 3) {
    fail('alice otp count', uploadAlice.body);
  }

  const uploadBob = await request(app)
    .post('/v1/keys/bundle')
    .set('Authorization', `Bearer ${bob.accessToken}`)
    .send(bobBundle);
  if (!uploadBob.body.success) fail('bob upload bundle', uploadBob.body);

  const fetch1 = await request(app)
    .get(`/v1/keys/users/${bob.userId}`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!fetch1.body.success) fail('fetch bob bundle #1', fetch1.body);
  const bundle1 = fetch1.body.data.bundles?.[0];
  if (!bundle1?.identityKey || !bundle1?.signedPreKey || !bundle1?.oneTimePreKey) {
    fail('bob bundle missing otp on first fetch', fetch1.body);
  }
  const consumedKeyId = bundle1.oneTimePreKey.keyId;

  const fetch2 = await request(app)
    .get(`/v1/keys/users/${bob.userId}`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!fetch2.body.success) fail('fetch bob bundle #2', fetch2.body);
  const bundle2 = fetch2.body.data.bundles?.[0];
  if (!bundle2?.oneTimePreKey) {
    fail('expected next otp on second fetch', fetch2.body);
  }
  if (bundle2.oneTimePreKey.keyId === consumedKeyId) {
    fail('otp was not consumed atomically', {
      consumedKeyId,
      second: bundle2.oneTimePreKey,
    });
  }

  const fetch3 = await request(app)
    .get(`/v1/keys/users/${bob.userId}`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!fetch3.body.success) fail('fetch bob bundle #3', fetch3.body);
  const bundle3 = fetch3.body.data.bundles?.[0];
  if (!bundle3?.oneTimePreKey) {
    fail('expected third otp', fetch3.body);
  }

  const fetch4 = await request(app)
    .get(`/v1/keys/users/${bob.userId}`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!fetch4.body.success) fail('fetch bob bundle #4', fetch4.body);
  const bundle4 = fetch4.body.data.bundles?.[0];
  if (bundle4?.oneTimePreKey) {
    fail('expected no otp after depleting stock', fetch4.body);
  }
  if (bundle4?.oneTimePreKeyCount !== 0) {
    fail('otp count should be 0', fetch4.body);
  }

  const topUp = await request(app)
    .post('/v1/keys/prekeys')
    .set('Authorization', `Bearer ${bob.accessToken}`)
    .send({
      oneTimePreKeys: [
        { keyId: 99, publicKey: fakePublicKey() },
        { keyId: 100, publicKey: fakePublicKey() },
      ],
    });
  if (!topUp.body.success || topUp.body.data.added !== 2) {
    fail('bob top-up prekeys', topUp.body);
  }

  const chatRes = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'direct', userId: bob.userId });
  if (!chatRes.body.success) fail('create chat', chatRes.body);
  const chatId = chatRes.body.data.chat.id;

  const plaintextSend = await request(app)
    .post(`/v1/chats/${chatId}/messages`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      clientMessageId: randomUUID(),
      type: 'text',
      text: 'hello plaintext-dev path',
    });
  if (!plaintextSend.body.success) fail('plaintext-dev send with E2E off', plaintextSend.body);
  if (plaintextSend.body.data.message.text !== 'hello plaintext-dev path') {
    fail('plaintext preview missing when E2E off', plaintextSend.body);
  }

  const config = require('../src/config');
  config.e2e.enabled = true;
  config.e2e.plaintextDev = false;
  process.env.E2E_ENABLED = 'true';
  process.env.PLAINTEXT_DEV = 'false';

  const missingCipher = await request(app)
    .post(`/v1/chats/${chatId}/messages`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      clientMessageId: randomUUID(),
      type: 'text',
      text: 'should fail without ciphertext',
    });
  if (missingCipher.body.success) fail('expected ciphertext required', missingCipher.body);
  if (
    missingCipher.body.error?.code !== 'VALIDATION_ERROR' &&
    missingCipher.body.error?.code !== 'CIPHERTEXT_REQUIRED'
  ) {
    fail('wrong error for missing ciphertext', missingCipher.body);
  }

  const cipherPayload = 'e2e.v1.' + randomBytes(48).toString('base64');
  const aliceSocket = await connectSocket(baseUrl, alice.accessToken);
  const bobSocket = await connectSocket(baseUrl, bob.accessToken);

  await new Promise((resolve, reject) => {
    aliceSocket.emit('chat:join', { chatId }, (ack) => {
      if (!ack?.success) reject(new Error('alice join failed'));
      else resolve();
    });
  });
  await new Promise((resolve, reject) => {
    bobSocket.emit('chat:join', { chatId }, (ack) => {
      if (!ack?.success) reject(new Error('bob join failed'));
      else resolve();
    });
  });

  const newPromise = waitForEvent(
    bobSocket,
    'message:new',
    (p) => p?.message?.chatId === chatId && p?.message?.ciphertext === cipherPayload,
  );

  const ack = await sendSocketMessage(aliceSocket, {
    chatId,
    clientMessageId: randomUUID(),
    type: 'text',
    text: '',
    ciphertext: cipherPayload,
  });
  if (!ack?.success) fail('e2e socket send', ack);
  if (ack.data.message.ciphertext !== cipherPayload) {
    fail('ciphertext not returned on ack', ack);
  }
  if (ack.data.message.plaintextPreview) {
    fail('plaintextPreview must be empty when E2E on and PLAINTEXT_DEV off', ack);
  }

  const delivered = await newPromise;
  if (delivered.message.ciphertext !== cipherPayload) {
    fail('peer did not receive ciphertext', delivered);
  }
  if (delivered.message.plaintextPreview) {
    fail('peer should not see plaintext preview in E2E prod mode', delivered);
  }

  config.e2e.enabled = true;
  config.e2e.plaintextDev = true;
  process.env.E2E_ENABLED = 'true';
  process.env.PLAINTEXT_DEV = 'true';

  const mixed = await request(app)
    .post(`/v1/chats/${chatId}/messages`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      clientMessageId: randomUUID(),
      type: 'text',
      text: 'dev preview ok',
      ciphertext: 'e2e.v1.dev.' + randomBytes(16).toString('base64'),
    });
  if (!mixed.body.success) fail('plaintext-dev + e2e send', mixed.body);
  if (mixed.body.data.message.plaintextPreview !== 'dev preview ok') {
    fail('expected plaintextPreview in plaintext-dev mode', mixed.body);
  }
  if (!mixed.body.data.message.ciphertext) {
    fail('expected ciphertext alongside plaintext-dev', mixed.body);
  }

  aliceSocket.close();
  bobSocket.close();
  server.close();
  await mongod.stop();

  console.log('PASS smoke:e2e — bundles, otp consume, ciphertext path, plaintext-dev');
  process.exit(0);
}

main().catch((err) => {
  console.error('FAIL smoke:e2e', err);
  process.exit(1);
});
