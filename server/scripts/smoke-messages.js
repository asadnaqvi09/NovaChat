/**
 * Smoke test for Module 5 Messaging — MongoMemoryServer + Socket.IO client.
 * Run: node scripts/smoke-messages.js
 */
const { randomUUID } = require('crypto');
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

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('novachat_messages_smoke');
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

  const alice = await bootstrapAuth(app, '+14155550301', 'Alice Msg');
  const bob = await bootstrapAuth(app, '+14155550302', 'Bob Msg');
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

  const aliceSocket = await connectSocket(baseUrl, alice.accessToken);
  const bobSocket = await connectSocket(baseUrl, bob.accessToken);
  await new Promise((r) => setTimeout(r, 200));
  console.log('3) sockets connected');

  const bobGotMessage = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('bob message:new timeout')), 5000);
    bobSocket.on('message:new', (payload) => {
      if (payload?.message?.text === 'Hello from Alice') {
        clearTimeout(timer);
        resolve(payload);
      }
    });
  });

  const clientMessageId = randomUUID();
  const sendAck = await emitWithAck(aliceSocket, 'message:send', {
    chatId,
    clientMessageId,
    type: 'text',
    text: 'Hello from Alice',
  });

  if (!sendAck?.success || sendAck.data.message.text !== 'Hello from Alice') {
    console.error('message:send failed', sendAck);
    process.exit(1);
  }
  console.log('4) message:send ack ok', sendAck.data.message.id);

  const bobPayload = await bobGotMessage;
  if (bobPayload.message?.text !== 'Hello from Alice') {
    console.error('bob did not get message', bobPayload);
    process.exit(1);
  }
  console.log('5) message:new to bob ok');

  const deliveredAck = await emitWithAck(bobSocket, 'message:delivered', {
    chatId,
    messageIds: [bobPayload.message.id],
  });
  if (!deliveredAck?.success) {
    console.error('delivered failed', deliveredAck);
    process.exit(1);
  }
  console.log('6) message:delivered ok');

  const seenAck = await emitWithAck(bobSocket, 'message:seen', {
    chatId,
    upToMessageId: bobPayload.message.id,
  });
  if (!seenAck?.success) {
    console.error('seen failed', seenAck);
    process.exit(1);
  }
  console.log('7) message:seen ok');

  const restSend = await request(app)
    .post(`/v1/chats/${chatId}/messages`)
    .set('Authorization', `Bearer ${bob.accessToken}`)
    .send({
      clientMessageId: randomUUID(),
      type: 'text',
      text: 'REST fallback hello',
    });
  if (!restSend.body.success) {
    console.error('REST send failed', restSend.body);
    process.exit(1);
  }
  console.log('8) REST POST /chats/:id/messages ok');

  const listRes = await request(app)
    .get(`/v1/chats/${chatId}/messages`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!listRes.body.success || listRes.body.data.messages.length < 2) {
    console.error('list failed', listRes.body);
    process.exit(1);
  }
  console.log('9) GET messages ok', listRes.body.data.messages.length);

  const idempotent = await emitWithAck(aliceSocket, 'message:send', {
    chatId,
    clientMessageId,
    type: 'text',
    text: 'Hello from Alice',
  });
  if (!idempotent?.success || idempotent.data.created !== false) {
    console.error('idempotent send failed', idempotent);
    process.exit(1);
  }
  console.log('10) clientMessageId idempotent ok');

  aliceSocket.close();
  bobSocket.close();
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongod.stop();
  console.log('\nMessages smoke test PASSED');
}

main().catch(async (err) => {
  console.error(err);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
