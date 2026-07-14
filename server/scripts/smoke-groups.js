/**
 * Smoke test for Module 9 Groups + admin.
 * Run: node scripts/smoke-groups.js
 */
const { randomUUID } = require('crypto');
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

function fail(step, body) {
  console.error(`FAIL ${step}`, body);
  process.exit(1);
}

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('novachat_groups_smoke');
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
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const alice = await bootstrapAuth(app, '+14155550901', 'Alice Groups');
  const bob = await bootstrapAuth(app, '+14155550902', 'Bob Groups');
  const carol = await bootstrapAuth(app, '+14155550903', 'Carol Groups');
  console.log('1) auth ok');

  const createRes = await request(app)
    .post('/v1/groups')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      name: 'Team Nova',
      description: 'Smoke group',
      memberIds: [bob.userId],
    });
  if (!createRes.body.success || createRes.body.data?.chat?.type !== 'group') {
    fail('create group', createRes.body);
  }
  const chatId = createRes.body.data.chat.id;
  if (createRes.body.data.myRole !== 'admin') {
    fail('create group admin role', createRes.body);
  }
  console.log('2) create group ok', chatId);

  const getRes = await request(app)
    .get(`/v1/groups/${chatId}`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!getRes.body.success || getRes.body.data.memberCount < 2) {
    fail('get group', getRes.body);
  }
  console.log('3) get group ok');

  const patchRes = await request(app)
    .patch(`/v1/groups/${chatId}`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ name: 'Team Nova Updated' });
  if (!patchRes.body.success || patchRes.body.data.chat.group.name !== 'Team Nova Updated') {
    fail('patch name', patchRes.body);
  }
  console.log('4) patch name ok');

  const addRes = await request(app)
    .post(`/v1/groups/${chatId}/members`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ userIds: [carol.userId] });
  if (!addRes.body.success || addRes.body.data.memberCount < 3) {
    fail('add member', addRes.body);
  }
  console.log('5) add member ok');

  const promoteRes = await request(app)
    .post(`/v1/groups/${chatId}/members/${bob.userId}/promote`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!promoteRes.body.success) {
    fail('promote', promoteRes.body);
  }
  const bobMember = promoteRes.body.data.members.find((m) => m.userId === bob.userId);
  if (!bobMember || bobMember.role !== 'admin') {
    fail('promote role', promoteRes.body);
  }
  console.log('6) promote ok');

  const demoteRes = await request(app)
    .post(`/v1/groups/${chatId}/members/${bob.userId}/demote`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!demoteRes.body.success) {
    fail('demote', demoteRes.body);
  }
  const bobAfter = demoteRes.body.data.members.find((m) => m.userId === bob.userId);
  if (!bobAfter || bobAfter.role !== 'member') {
    fail('demote role', demoteRes.body);
  }
  console.log('7) demote ok');

  const adminsOnlyRes = await request(app)
    .patch(`/v1/groups/${chatId}`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ adminsOnlyMessaging: true });
  if (!adminsOnlyRes.body.success) {
    fail('adminsOnlyMessaging', adminsOnlyRes.body);
  }
  console.log('8) adminsOnlyMessaging enabled');

  const bobSend = await request(app)
    .post(`/v1/chats/${chatId}/messages`)
    .set('Authorization', `Bearer ${bob.accessToken}`)
    .send({
      type: 'text',
      text: 'should fail',
      clientMessageId: randomUUID(),
    });
  if (bobSend.body.success || bobSend.body.error?.code !== 'ADMINS_ONLY_MESSAGING') {
    fail('admins-only blocks non-admin', bobSend.body);
  }
  console.log('9) non-admin send blocked ok');

  const aliceSend = await request(app)
    .post(`/v1/chats/${chatId}/messages`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      type: 'text',
      text: 'admin can send',
      clientMessageId: randomUUID(),
    });
  if (!aliceSend.body.success) {
    fail('admin send', aliceSend.body);
  }
  console.log('10) admin send ok');

  const socketBob = await connectSocket(baseUrl, bob.accessToken);
  const socketAck = await emitWithAck(socketBob, 'message:send', {
    chatId,
    type: 'text',
    text: 'socket should fail',
    clientMessageId: randomUUID(),
  });
  if (socketAck?.success || socketAck?.error?.code !== 'ADMINS_ONLY_MESSAGING') {
    fail('socket admins-only', socketAck);
  }
  socketBob.disconnect();
  console.log('11) socket admins-only block ok');

  await request(app)
    .patch(`/v1/groups/${chatId}`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ adminsOnlyMessaging: false });

  const inviteRes = await request(app)
    .post(`/v1/groups/${chatId}/invite-link`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!inviteRes.body.success || !inviteRes.body.data?.inviteLink?.code) {
    fail('invite-link', inviteRes.body);
  }
  const inviteCode = inviteRes.body.data.inviteLink.code;
  console.log('12) invite-link ok', inviteCode);

  const dave = await bootstrapAuth(app, '+14155550904', 'Dave Groups');
  const joinRes = await request(app)
    .post(`/v1/groups/join/${inviteCode}`)
    .set('Authorization', `Bearer ${dave.accessToken}`);
  if (!joinRes.body.success || joinRes.body.data.myRole !== 'member') {
    fail('join invite', joinRes.body);
  }
  console.log('13) join via invite ok');

  const leaveRes = await request(app)
    .post(`/v1/groups/${chatId}/leave`)
    .set('Authorization', `Bearer ${carol.accessToken}`);
  if (!leaveRes.body.success || !leaveRes.body.data?.left) {
    fail('leave', leaveRes.body);
  }
  console.log('14) leave ok');

  const kickRes = await request(app)
    .delete(`/v1/groups/${chatId}/members/${bob.userId}`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!kickRes.body.success) {
    fail('kick', kickRes.body);
  }
  const bobStill = kickRes.body.data.members.find((m) => m.userId === bob.userId);
  if (bobStill) {
    fail('kick still present', kickRes.body);
  }
  console.log('15) kick ok');

  const iconUrlRes = await request(app)
    .post(`/v1/groups/${chatId}/icon`)
    .set('Authorization', `Bearer ${alice.accessToken}`);
  if (!iconUrlRes.body.success || !iconUrlRes.body.data?.upload?.signature) {
    fail('icon upload-url', iconUrlRes.body);
  }
  const iconUpload = iconUrlRes.body.data.upload;
  const iconConfirm = await request(app)
    .post(`/v1/groups/${chatId}/icon/confirm`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      publicId: iconUpload.publicId,
      secureUrl: `https://res.cloudinary.com/demo/image/upload/${iconUpload.publicId}.jpg`,
    });
  if (!iconConfirm.body.success || !iconConfirm.body.data.chat.group.iconUrl) {
    fail('icon confirm', iconConfirm.body);
  }
  console.log('16) icon upload+confirm ok');

  const listRes = await request(app)
    .get('/v1/chats?filter=active')
    .set('Authorization', `Bearer ${alice.accessToken}`);
  const listed = (listRes.body.data?.chats || []).find((c) => c.id === chatId);
  if (!listed || listed.type !== 'group' || listed.title !== 'Team Nova Updated') {
    fail('chats list group', listRes.body);
  }
  console.log('17) chats list includes group ok');

  await mongooseCleanup(server, mongod);
  console.log('SMOKE GROUPS PASSED');
  process.exit(0);
}

async function mongooseCleanup(server, mongod) {
  const mongoose = require('mongoose');
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongod.stop();
}

main().catch(async (error) => {
  console.error('SMOKE GROUPS FAILED', error);
  process.exit(1);
});
