/**
 * Smoke test for Module 12 Calls — MongoMemoryServer + Socket.IO /calls namespace.
 * Run: node scripts/smoke-calls.js
 */
const { MongoMemoryServer } = require('mongodb-memory-server');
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

  return { accessToken, userId, phone };
}

function connectCallsSocket(url, token) {
  return new Promise((resolve, reject) => {
    const socket = ioClient(`${url}/calls`, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
    });
    const timer = setTimeout(() => reject(new Error('calls socket connect timeout')), 8000);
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
  process.env.MONGODB_URI = mongod.getUri('novachat_calls_smoke');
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

  const alice = await bootstrapAuth(app, '+14155553001', 'Alice Calls');
  const bob = await bootstrapAuth(app, '+14155553002', 'Bob Calls');
  console.log('1) auth ok');

  const chatRes = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'direct', userId: bob.userId });
  if (!chatRes.body.success) fail('create chat', chatRes.body);
  const chatId = chatRes.body.data.chat.id;
  console.log('2) chat ok', chatId);

  const iceRes = await request(app)
    .get('/v1/calls/ice-servers')
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!iceRes.body.success || !Array.isArray(iceRes.body.data?.iceServers)) {
    fail('ice-servers', iceRes.body);
  }
  console.log('3) ice-servers ok', iceRes.body.data.iceServers.length);

  const aliceSock = await connectCallsSocket(baseUrl, alice.accessToken);
  const bobSock = await connectCallsSocket(baseUrl, bob.accessToken);
  console.log('4) /calls sockets connected');

  const bobIncoming = waitForEvent(
    bobSock,
    'call:incoming',
    (p) => p?.call?.chatId === chatId && p?.call?.type === 'voice',
  );

  const createRes = await request(app)
    .post('/v1/calls')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ chatId, type: 'voice' });
  if (!createRes.body.success || createRes.body.data?.call?.status !== 'ringing') {
    fail('create call', createRes.body);
  }
  const callId = createRes.body.data.call.id;
  console.log('5) call created ringing', callId);

  const incoming = await bobIncoming;
  if (incoming.call.id !== callId) fail('incoming callId mismatch', incoming);
  console.log('6) bob got call:incoming');

  await emitWithAck(aliceSock, 'call:join', { callId });

  const aliceAccepted = waitForEvent(
    aliceSock,
    'call:accept',
    (p) => p?.callId === callId && p?.userId === bob.userId,
  );

  const acceptAck = await emitWithAck(bobSock, 'call:accept', { callId });
  if (!acceptAck?.success || acceptAck.data?.call?.status !== 'connected') {
    fail('call:accept ack', acceptAck);
  }
  await aliceAccepted;
  console.log('7) bob accepted — alice got call:accept');

  const bobOfferPromise = waitForEvent(
    bobSock,
    'call:offer',
    (p) => p?.callId === callId && p?.fromUserId === alice.userId,
  );
  const offerAck = await emitWithAck(aliceSock, 'call:offer', {
    callId,
    targetUserId: bob.userId,
    sdp: { type: 'offer', sdp: 'v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\n' },
  });
  if (!offerAck?.success) fail('offer relay', offerAck);
  await bobOfferPromise;
  console.log('8) offer relayed');

  const aliceAnswerPromise = waitForEvent(
    aliceSock,
    'call:answer',
    (p) => p?.callId === callId && p?.fromUserId === bob.userId,
  );
  await emitWithAck(bobSock, 'call:answer', {
    callId,
    targetUserId: alice.userId,
    sdp: { type: 'answer', sdp: 'v=0\r\no=- 2 2 IN IP4 127.0.0.1\r\n' },
  });
  await aliceAnswerPromise;

  const bobCandPromise = waitForEvent(
    bobSock,
    'call:candidate',
    (p) => p?.callId === callId && p?.candidate?.candidate,
  );
  await emitWithAck(aliceSock, 'call:candidate', {
    callId,
    targetUserId: bob.userId,
    candidate: { candidate: 'candidate:1 1 UDP 2122260223 127.0.0.1 54400 typ host', sdpMid: '0' },
  });
  await bobCandPromise;
  console.log('9) answer + ice candidate relayed');

  const bobEndPromise = waitForEvent(bobSock, 'call:end', (p) => p?.callId === callId);
  const endAck = await emitWithAck(aliceSock, 'call:end', { callId });
  if (!endAck?.success) fail('call:end', endAck);
  await bobEndPromise;
  console.log('10) call ended');

  const historyRes = await request(app)
    .get('/v1/calls/history')
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!historyRes.body.success || !historyRes.body.data?.calls?.length) {
    fail('history', historyRes.body);
  }
  const listed = historyRes.body.data.calls.find((c) => c.id === callId);
  if (!listed || listed.direction !== 'outgoing') fail('history entry', historyRes.body.data);
  console.log('11) history ok');

  const carol = await bootstrapAuth(app, '+14155553003', 'Carol Calls');
  const groupRes = await request(app)
    .post('/v1/groups')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      name: 'Call Squad',
      memberIds: [bob.userId, carol.userId],
    });
  if (!groupRes.body.success) fail('create group', groupRes.body);
  const groupChatIdResolved = groupRes.body.data.chat.id;

  const groupCallRes = await request(app)
    .post('/v1/calls')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ chatId: groupChatIdResolved, type: 'video' });
  if (!groupCallRes.body.success || groupCallRes.body.data?.call?.scope !== 'group') {
    fail('group call', groupCallRes.body);
  }
  if (groupCallRes.body.data.call.participants.length !== 3) {
    fail('group participants', groupCallRes.body.data);
  }
  console.log('12) group video call ok', groupCallRes.body.data.call.id);

  const endGroup = await request(app)
    .patch(`/v1/calls/${groupCallRes.body.data.call.id}`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ action: 'end' });
  if (!endGroup.body.success) fail('end group call', endGroup.body);

  aliceSock.disconnect();
  bobSock.disconnect();
  server.close();
  await mongod.stop();
  console.log('PASS smoke:calls');
  process.exit(0);
}

main().catch((err) => {
  console.error('smoke:calls crashed', err);
  process.exit(1);
});
