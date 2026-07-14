/**
 * Smoke test for Module 7 Presence & typing — MongoMemoryServer + Socket.IO client.
 * Run: node scripts/smoke-presence.js
 */
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const http = require('http');
const request = require('supertest');
const { io: ioClient } = require('socket.io-client');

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

function emitWithAck(socket, event, payload, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} ack timeout`)), timeoutMs);
    socket.emit(event, payload, (response) => {
      clearTimeout(timer);
      resolve(response);
    });
  });
}

function waitForEvent(socket, event, predicate, timeoutMs = 5000) {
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

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('novachat_presence_smoke');
  process.env.NODE_ENV = 'development';
  process.env.JWT_ACCESS_SECRET = 'smoke_test_access_secret_32chars_ok';
  process.env.JWT_REFRESH_SECRET = 'smoke_test_refresh_secret_32chars_ok';
  process.env.OTP_SALT = 'smoke_otp_salt_value';
  process.env.PRESENCE_GRACE_MS = '200';
  process.env.PORT = '0';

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

  const alice = await bootstrapAuth(app, '+14155550701', 'Alice Presence');
  const bob = await bootstrapAuth(app, '+14155550702', 'Bob Presence');
  console.log('1) auth ok');

  const chatRes = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'direct', userId: bob.userId });
  if (!chatRes.body.success) {
    console.error('create chat failed', chatRes.body);
    process.exit(1);
  }
  const chatId = chatRes.body.data.chat.id;
  console.log('2) chat ok', chatId);

  const bobSocket = await connectSocket(baseUrl, bob.accessToken);
  await new Promise((r) => setTimeout(r, 150));

  const aliceOnlinePromise = waitForEvent(
    bobSocket,
    'presence:update',
    (p) => String(p.userId) === String(alice.userId) && p.isOnline === true,
  );

  const aliceSocket = await connectSocket(baseUrl, alice.accessToken);
  const aliceOnline = await aliceOnlinePromise;
  if (!aliceOnline.isOnline) {
    console.error('alice online presence missing', aliceOnline);
    process.exit(1);
  }
  console.log('3) presence:update online ok');

  const presenceGet = await emitWithAck(bobSocket, 'presence:get', {
    userId: alice.userId,
  });
  if (!presenceGet?.success || !presenceGet.data?.presence?.isOnline) {
    console.error('presence:get failed', presenceGet);
    process.exit(1);
  }
  console.log('4) presence:get ok');

  const typingStartPromise = waitForEvent(
    bobSocket,
    'typing:start',
    (p) => String(p.chatId) === String(chatId) && String(p.userId) === String(alice.userId),
  );
  const typingStartAck = await emitWithAck(aliceSocket, 'typing:start', { chatId });
  if (!typingStartAck?.success) {
    console.error('typing:start ack failed', typingStartAck);
    process.exit(1);
  }
  await typingStartPromise;
  console.log('5) typing:start ok');

  const typingStopPromise = waitForEvent(
    bobSocket,
    'typing:stop',
    (p) => String(p.chatId) === String(chatId) && String(p.userId) === String(alice.userId),
  );
  const typingStopAck = await emitWithAck(aliceSocket, 'typing:stop', { chatId });
  if (!typingStopAck?.success) {
    console.error('typing:stop ack failed', typingStopAck);
    process.exit(1);
  }
  await typingStopPromise;
  console.log('6) typing:stop ok');

  const recordingStartPromise = waitForEvent(
    bobSocket,
    'voice:recording:start',
    (p) => String(p.chatId) === String(chatId),
  );
  const recordingAck = await emitWithAck(aliceSocket, 'voice:recording:start', { chatId });
  if (!recordingAck?.success) {
    console.error('recording start failed', recordingAck);
    process.exit(1);
  }
  await recordingStartPromise;
  await emitWithAck(aliceSocket, 'voice:recording:stop', { chatId });
  console.log('7) voice recording indicators ok');

  const aliceOfflinePromise = waitForEvent(
    bobSocket,
    'presence:update',
    (p) => String(p.userId) === String(alice.userId) && p.isOnline === false,
    8000,
  );
  aliceSocket.close();
  const aliceOffline = await aliceOfflinePromise;
  if (aliceOffline.isOnline) {
    console.error('alice offline presence missing', aliceOffline);
    process.exit(1);
  }
  if (!aliceOffline.lastSeenAt) {
    console.error('lastSeenAt missing on offline', aliceOffline);
    process.exit(1);
  }
  console.log('8) presence:update offline + lastSeen ok');

  bobSocket.close();
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongod.stop();
  console.log('\nPresence smoke test PASSED');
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
