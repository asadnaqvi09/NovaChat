/**
 * Smoke test for Module 8 Media & voice.
 * Run: node scripts/smoke-media.js
 *
 * Uses fake Cloudinary credentials for signature + confirm path (no real upload).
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
  process.env.MONGODB_URI = mongod.getUri('novachat_media_smoke');
  process.env.NODE_ENV = 'development';
  process.env.JWT_ACCESS_SECRET = 'smoke_test_access_secret_32chars_ok';
  process.env.JWT_REFRESH_SECRET = 'smoke_test_refresh_secret_32chars_ok';
  process.env.OTP_SALT = 'smoke_otp_salt_value';
  process.env.CLOUDINARY_CLOUD_NAME = 'novachat_smoke_cloud';
  process.env.CLOUDINARY_API_KEY = 'smoke_cloudinary_api_key';
  process.env.CLOUDINARY_API_SECRET = 'smoke_cloudinary_api_secret_value';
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

  const alice = await bootstrapAuth(app, '+14155550801', 'Alice Media');
  const bob = await bootstrapAuth(app, '+14155550802', 'Bob Media');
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

  const uploadUrlRes = await request(app)
    .post('/v1/media/upload-url')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'image', chatId });
  if (!uploadUrlRes.body.success || !uploadUrlRes.body.data.upload?.signature) {
    console.error('upload-url failed', uploadUrlRes.body);
    process.exit(1);
  }
  const imageUpload = uploadUrlRes.body.data.upload;
  console.log('3) POST /media/upload-url image ok');

  const confirmImage = await request(app)
    .post('/v1/media/confirm')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      type: 'image',
      chatId,
      publicId: imageUpload.publicId,
      secureUrl: `https://res.cloudinary.com/demo/image/upload/${imageUpload.publicId}.jpg`,
      mimeType: 'image/jpeg',
      bytes: 120000,
      width: 800,
      height: 600,
    });
  if (!confirmImage.body.success) {
    console.error('confirm image failed', confirmImage.body);
    process.exit(1);
  }
  const imageMediaId = confirmImage.body.data.media.id;
  console.log('4) POST /media/confirm image ok', imageMediaId);

  const aliceSocket = await connectSocket(baseUrl, alice.accessToken);
  const bobSocket = await connectSocket(baseUrl, bob.accessToken);
  await new Promise((r) => setTimeout(r, 150));

  const bobGotImage = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('bob image message timeout')), 5000);
    bobSocket.on('message:new', (payload) => {
      if (payload?.message?.type === 'image') {
        clearTimeout(timer);
        resolve(payload.message);
      }
    });
  });

  const imageSend = await emitWithAck(aliceSocket, 'message:send', {
    chatId,
    clientMessageId: randomUUID(),
    type: 'image',
    metadata: { mediaAttachmentId: imageMediaId },
  });
  if (!imageSend?.success || imageSend.data.message.type !== 'image') {
    console.error('image message:send failed', imageSend);
    process.exit(1);
  }
  if (!imageSend.data.message.metadata?.secureUrl) {
    console.error('image metadata missing', imageSend.data.message.metadata);
    process.exit(1);
  }
  const bobImage = await bobGotImage;
  if (bobImage.metadata?.mediaAttachmentId !== imageMediaId) {
    console.error('bob image mismatch', bobImage);
    process.exit(1);
  }
  console.log('5) image message send/receive ok');

  const voiceUrlRes = await request(app)
    .post('/v1/media/upload-url')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({ type: 'voice', chatId });
  if (!voiceUrlRes.body.success) {
    console.error('voice upload-url failed', voiceUrlRes.body);
    process.exit(1);
  }
  const voiceUpload = voiceUrlRes.body.data.upload;

  const confirmVoice = await request(app)
    .post('/v1/media/confirm')
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      type: 'voice',
      chatId,
      publicId: voiceUpload.publicId,
      secureUrl: `https://res.cloudinary.com/demo/video/upload/${voiceUpload.publicId}.m4a`,
      mimeType: 'audio/m4a',
      bytes: 64000,
      durationMs: 2500,
      waveform: [0.2, 0.4, 0.8, 0.5, 0.3],
    });
  if (!confirmVoice.body.success) {
    console.error('confirm voice failed', confirmVoice.body);
    process.exit(1);
  }
  const voiceMediaId = confirmVoice.body.data.media.id;
  console.log('6) voice confirm ok', voiceMediaId);

  const voiceSend = await request(app)
    .post(`/v1/chats/${chatId}/messages`)
    .set('Authorization', `Bearer ${alice.accessToken}`)
    .send({
      clientMessageId: randomUUID(),
      type: 'voice',
      metadata: { mediaAttachmentId: voiceMediaId },
    });
  if (!voiceSend.body.success || voiceSend.body.data.message.type !== 'voice') {
    console.error('voice REST send failed', voiceSend.body);
    process.exit(1);
  }
  if (voiceSend.body.data.message.metadata.durationMs !== 2500) {
    console.error('voice duration missing', voiceSend.body.data.message.metadata);
    process.exit(1);
  }
  console.log('7) voice message REST ok');

  const getMedia = await request(app)
    .get(`/v1/media/${voiceMediaId}`)
    .set('Authorization', `Bearer ${bob.accessToken}`);
  if (!getMedia.body.success || getMedia.body.data.media.id !== voiceMediaId) {
    console.error('GET media as peer failed', getMedia.body);
    process.exit(1);
  }
  console.log('8) GET /media/:id peer access ok');

  process.env.CLOUDINARY_CLOUD_NAME = '';
  process.env.CLOUDINARY_API_KEY = '';
  process.env.CLOUDINARY_API_SECRET = '';
  delete require.cache[require.resolve('../src/config')];
  delete require.cache[require.resolve('../src/config/cloudinary')];

  aliceSocket.close();
  bobSocket.close();
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongod.stop();
  console.log('\nMedia smoke test PASSED');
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
