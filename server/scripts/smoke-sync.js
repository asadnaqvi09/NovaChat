/**
 * Smoke test for Module 11 Sync + multi-device — MongoMemoryServer + Socket.IO client.
 * Run: node scripts/smoke-sync.js
 */
const { MongoMemoryServer } = require('mongodb-memory-server');
const http = require('http');
const request = require('supertest');
const { io: ioClient } = require('socket.io-client');

async function bootstrapAuth(app, phone, displayName, deviceName) {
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
      device: {
        platform: 'android',
        appVersion: '1.0.0',
        deviceName: deviceName || displayName,
      },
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

  return { accessToken, userId, phone, deviceId };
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

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('novachat_sync_smoke');
  process.env.NODE_ENV = 'development';
  process.env.JWT_ACCESS_SECRET = 'smoke_test_access_secret_32chars_ok';
  process.env.JWT_REFRESH_SECRET = 'smoke_test_refresh_secret_32chars_ok';
  process.env.OTP_SALT = 'smoke_otp_salt_value';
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

  const phone = '+14155552011';
  const deviceA = await bootstrapAuth(app, phone, 'Alice Sync', 'Device A');
  const deviceB = await bootstrapAuth(app, phone, 'Alice Sync', 'Device B');

  if (deviceA.userId !== deviceB.userId) {
    fail('same user required', { a: deviceA.userId, b: deviceB.userId });
  }
  if (deviceA.deviceId === deviceB.deviceId) {
    fail('two devices required', { a: deviceA.deviceId, b: deviceB.deviceId });
  }
  console.log('1) two devices auth ok', { userId: deviceA.userId });

  const peer = await bootstrapAuth(app, '+14155552012', 'Bob Peer', 'Bob Phone');

  const chatRes = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${deviceA.accessToken}`)
    .send({ type: 'direct', userId: peer.userId });
  if (!chatRes.body.success || !chatRes.body.data?.chat?.id) {
    fail('create chat', chatRes.body);
  }
  const chatId = chatRes.body.data.chat.id;
  console.log('2) direct chat created', { chatId });

  const socketB = await connectSocket(baseUrl, deviceB.accessToken);
  const pinDeltaPromise = waitForEvent(
    socketB,
    'sync:delta',
    (p) => p?.action === 'chat.pin' && p?.payload?.chatId === chatId,
  );

  const pinRes = await request(app)
    .patch(`/v1/chats/${chatId}/pin`)
    .set('Authorization', `Bearer ${deviceA.accessToken}`);
  if (!pinRes.body.success || !pinRes.body.data?.chat?.membership?.pinnedAt) {
    fail('pin chat', pinRes.body);
  }
  console.log('3) device A pinned chat');

  const pinDelta = await pinDeltaPromise;
  if (!pinDelta.seq || pinDelta.entityType !== 'chat') {
    fail('socket sync:delta pin shape', pinDelta);
  }
  console.log('4) device B received sync:delta pin', { seq: pinDelta.seq });

  const syncAfterPin = await request(app)
    .get('/v1/sync?since=0')
    .set('Authorization', `Bearer ${deviceB.accessToken}`);
  if (!syncAfterPin.body.success) {
    fail('GET /sync after pin', syncAfterPin.body);
  }
  const pinEvents = syncAfterPin.body.data.events.filter((e) => e.action === 'chat.pin');
  if (pinEvents.length < 1) {
    fail('REST sync pin event missing', syncAfterPin.body.data);
  }
  if (syncAfterPin.body.data.latestSeq < pinDelta.seq) {
    fail('latestSeq behind pin', syncAfterPin.body.data);
  }
  console.log('5) device B REST catch-up sees pin', {
    latestSeq: syncAfterPin.body.data.latestSeq,
    events: syncAfterPin.body.data.events.length,
  });

  const archiveDeltaPromise = waitForEvent(
    socketB,
    'sync:delta',
    (p) => p?.action === 'chat.archive' && p?.payload?.chatId === chatId,
  );

  const archiveRes = await request(app)
    .patch(`/v1/chats/${chatId}/archive`)
    .set('Authorization', `Bearer ${deviceA.accessToken}`);
  if (!archiveRes.body.success || !archiveRes.body.data?.chat?.membership?.archivedAt) {
    fail('archive chat', archiveRes.body);
  }
  const archiveDelta = await archiveDeltaPromise;
  console.log('6) archive + sync:delta ok', { seq: archiveDelta.seq });

  const msgRes = await request(app)
    .post(`/v1/chats/${chatId}/messages`)
    .set('Authorization', `Bearer ${deviceA.accessToken}`)
    .send({
      type: 'text',
      text: 'Sync star me',
      clientMessageId: `smoke-sync-msg-${Date.now()}`,
    });
  if (!msgRes.body.success || !msgRes.body.data?.message?.id) {
    fail('send message', msgRes.body);
  }
  const messageId = msgRes.body.data.message.id;

  const starDeltaPromise = waitForEvent(
    socketB,
    'sync:delta',
    (p) => p?.action === 'message.star' && p?.payload?.messageId === messageId,
  );

  const starRes = await request(app)
    .post(`/v1/messages/${messageId}/star`)
    .set('Authorization', `Bearer ${deviceA.accessToken}`);
  if (!starRes.body.success) {
    fail('star message', starRes.body);
  }
  const starDelta = await starDeltaPromise;
  console.log('7) star + sync:delta ok', { seq: starDelta.seq });

  const sinceBeforeStar = Math.max(0, starDelta.seq - 1);
  const pageRes = await request(app)
    .get(`/v1/sync?since=${sinceBeforeStar}&limit=1`)
    .set('Authorization', `Bearer ${deviceB.accessToken}`);
  if (!pageRes.body.success) {
    fail('sync pagination', pageRes.body);
  }
  if (pageRes.body.data.events.length !== 1) {
    fail('expected one event with limit=1', pageRes.body.data);
  }
  if (pageRes.body.data.events[0].seq <= sinceBeforeStar) {
    fail('since filter broken', pageRes.body.data);
  }
  console.log('8) since pagination ok', {
    since: sinceBeforeStar,
    nextCursor: pageRes.body.data.nextCursor,
    hasMore: pageRes.body.data.hasMore,
  });

  const seqRes = await request(app)
    .get('/v1/sync/seq')
    .set('Authorization', `Bearer ${deviceB.accessToken}`);
  if (!seqRes.body.success || typeof seqRes.body.data?.latestSeq !== 'number') {
    fail('GET /sync/seq', seqRes.body);
  }
  console.log('9) GET /sync/seq ok', seqRes.body.data);

  socketB.disconnect();
  server.close();
  await mongod.stop();
  console.log('PASS smoke:sync');
  process.exit(0);
}

main().catch((err) => {
  console.error('smoke:sync crashed', err);
  process.exit(1);
});
