/**
 * Smoke test for Module 6 messaging extras.
 * Run: node scripts/smoke-messages-extras.js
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
  if (!otpRes.body.success) throw new Error(JSON.stringify(otpRes.body));

  const verifyRes = await request(app)
    .post('/v1/auth/otp/verify')
    .send({
      phone,
      otp: otpRes.body.data.devOtp,
      device: { platform: 'android', appVersion: '1.0.0', deviceName: displayName },
    });
  if (!verifyRes.body.success) throw new Error(JSON.stringify(verifyRes.body));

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
    const timer = setTimeout(() => reject(new Error('socket timeout')), 8000);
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

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('novachat_messages_extras_smoke');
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
  const { initSockets } = require('../src/sockets');
  const server = http.createServer(app);
  await initSockets(server);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const alice = await bootstrapAuth(app, '+14155550401', 'Alice Extra');
  const bob = await bootstrapAuth(app, '+14155550402', 'Bob Extra');
  const cara = await bootstrapAuth(app, '+14155550403', 'Cara Extra');

  const chat1 = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'direct', userId: bob.userId });
  const chatId = chat1.body.data.chat.id;

  const chat2 = await request(app)
    .post('/v1/chats')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'direct', userId: cara.userId });
  const chat2Id = chat2.body.data.chat.id;

  const rootMsg = await request(app)
    .post(`/v1/chats/${chatId}/messages`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ clientMessageId: randomUUID(), type: 'text', text: 'Root message' });
  const rootId = rootMsg.body.data.message.id;
  console.log('1) root message ok');

  const replyMsg = await request(app)
    .post(`/v1/chats/${chatId}/messages`)
    .set('Authorization', `Bearer ${bob.accessToken}`)
    .send({
      clientMessageId: randomUUID(),
      type: 'text',
      text: 'Reply to root',
      replyToMessageId: rootId,
    });
  if (!replyMsg.body.success || replyMsg.body.data.message.replyTo?.id !== rootId) {
    console.error('reply failed', replyMsg.body);
    process.exit(1);
  }
  console.log('2) reply ok');

  const bobSocket = await connectSocket(baseUrl, bob.accessToken);
  await new Promise((r) => setTimeout(r, 150));

  const reactionPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('reaction event timeout')), 4000);
    bobSocket.on('reaction:update', (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });

  const reactRes = await request(app)
    .post(`/v1/messages/${rootId}/reactions`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ emoji: '👍' });
  if (!reactRes.body.success) {
    console.error('react failed', reactRes.body);
    process.exit(1);
  }
  const reactionEvent = await reactionPromise;
  if (reactionEvent.emoji !== '👍') {
    console.error('bad reaction event', reactionEvent);
    process.exit(1);
  }
  console.log('3) reaction ok');

  const starRes = await request(app)
    .post(`/v1/messages/${rootId}/star`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!starRes.body.success || !starRes.body.data.message.isStarred) {
    console.error('star failed', starRes.body);
    process.exit(1);
  }
  const starred = await request(app)
    .get('/v1/messages/starred')
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!starred.body.success || starred.body.data.messages.length < 1) {
    console.error('starred list failed', starred.body);
    process.exit(1);
  }
  console.log('4) star ok');

  const forwardRes = await request(app)
    .post(`/v1/messages/${rootId}/forward`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ toChatIds: [chat2Id] });
  if (!forwardRes.body.success || forwardRes.body.data.count !== 1) {
    console.error('forward failed', forwardRes.body);
    process.exit(1);
  }
  console.log('5) forward ok');

  const tooMany = await request(app)
    .post(`/v1/messages/${rootId}/forward`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      toChatIds: [chatId, chat2Id, chatId, chat2Id, chatId, chat2Id],
    });
  if (tooMany.status !== 400) {
    console.error('expected forward limit', tooMany.body);
    process.exit(1);
  }
  console.log('6) forward limit ok');

  const delMe = await request(app)
    .delete(`/v1/messages/${replyMsg.body.data.message.id}?scope=me`)
    .set('Authorization', `Bearer ${bob.accessToken}`);
  if (!delMe.body.success || !delMe.body.data.deleted) {
    console.error('delete me failed', delMe.body);
    process.exit(1);
  }
  console.log('7) delete for me ok');

  const delEveryone = await request(app)
    .delete(`/v1/messages/${rootId}?scope=everyone`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!delEveryone.body.success || !delEveryone.body.data.message.deletedForEveryone) {
    console.error('delete everyone failed', delEveryone.body);
    process.exit(1);
  }
  console.log('8) delete for everyone ok');

  bobSocket.close();
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongod.stop();
  console.log('\nMessages extras smoke test PASSED');
}

main().catch(async (err) => {
  console.error(err);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
