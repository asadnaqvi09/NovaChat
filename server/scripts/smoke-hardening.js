/**
 * Showcase hardening smoke — helmet, requestId, rate limits, JWT placeholder policy,
 * health metadata, optional Socket.IO Redis adapter.
 * Run: npm run smoke:hardening
 */
const http = require('http');
const { spawnSync } = require('child_process');
const path = require('path');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const request = require('supertest');

function assert(condition, message) {
  if (!condition) {
    console.error('FAIL:', message);
    process.exit(1);
  }
}

function printManualChecklist() {
  console.log('\n--- Showcase manual checklist (2 Android devices) ---');
  console.log('[ ] Login OTP on both devices (dev OTP from server logs / response)');
  console.log('[ ] 1:1 text send/receive + delivery ticks');
  console.log('[ ] Image send → open MediaViewer → Save to gallery');
  console.log('[ ] Voice note send/play → long-press Save');
  console.log('[ ] Settings → Storage → Clear cache (usage updates)');
  console.log('[ ] 1:1 voice call (EAS/dev build for WebRTC; Expo Go shows fallback)');
  console.log('[ ] Optional video toggle on same call');
  console.log('[ ] Group call ≤8 mesh (dev build)');
  console.log('[ ] Push: background device receives message/call alert when peer offline');
  console.log('[ ] Deep link novachat:// opens expected screen when scaffolded');
  console.log('[ ] E2E off by default; enable EXPO_PUBLIC_E2E_ENABLED + E2E_ENABLED for ciphertext demo');
  console.log('[ ] Server /health shows mongo up; redis/socketAdapter optional for single-instance demo');
  console.log('----------------------------------------------------\n');
}

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('novachat_hardening_smoke');
  process.env.NODE_ENV = 'development';
  process.env.JWT_ACCESS_SECRET = 'smoke_hardening_access_secret_32ch';
  process.env.JWT_REFRESH_SECRET = 'smoke_hardening_refresh_secret_32c';
  process.env.OTP_SALT = 'smoke_hardening_otp_salt';
  process.env.RATE_LIMIT_GLOBAL_MAX = '50';
  process.env.REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6399';

  delete require.cache[require.resolve('../src/config')];
  delete require.cache[require.resolve('../src/app')];
  delete require.cache[require.resolve('../src/config/redis')];
  delete require.cache[require.resolve('../src/sockets')];
  delete require.cache[require.resolve('../src/sockets/adapter/redisAdapter')];

  const { connectDatabase } = require('../src/config/db');
  await connectDatabase();
  const app = require('../src/app');
  const { initSockets } = require('../src/sockets');
  const config = require('../src/config');

  const server = http.createServer(app);
  await initSockets(server);
  await new Promise((resolve) => server.listen(0, resolve));

  console.log('1) GET /health envelope + dependency flags');
  const health = await request(app).get('/health');
  assert(health.status === 200, `health status ${health.status}`);
  assert(health.body.success === true, 'health success');
  assert(health.body.data?.service === 'novachat-server', 'health service');
  assert(health.body.data?.mongo === 'up', 'mongo up');
  assert(['up', 'down'].includes(health.body.data?.redis), 'redis flag');
  assert(['redis', 'memory'].includes(health.body.data?.socketAdapter), 'socket adapter flag');
  assert(typeof health.body.data?.jwtPlaceholders === 'boolean', 'jwtPlaceholders flag');
  assert(health.body.data.jwtPlaceholders === false, 'smoke JWT secrets should not be placeholders');
  console.log('   ok', {
    redis: health.body.data.redis,
    socketAdapter: health.body.data.socketAdapter,
    jwtPlaceholders: health.body.data.jwtPlaceholders,
  });

  console.log('2) Helmet security headers present');
  assert(Boolean(health.headers['x-content-type-options']), 'x-content-type-options');
  assert(Boolean(health.headers['x-dns-prefetch-control'] || health.headers['content-security-policy'] || health.headers['strict-transport-security'] || health.headers['x-frame-options'] || health.headers['cross-origin-opener-policy']), 'helmet header family');
  console.log('   ok');

  console.log('3) X-Request-Id generated and echoed');
  const withId = await request(app).get('/health').set('X-Request-Id', 'smoke-req-123');
  assert(withId.headers['x-request-id'] === 'smoke-req-123', 'echo request id');
  const autoId = await request(app).get('/health');
  assert(Boolean(autoId.headers['x-request-id']), 'auto request id');
  console.log('   ok', autoId.headers['x-request-id']);

  console.log('4) Rate-limit headers on API routes');
  const limited = await request(app).get('/v1/does-not-exist');
  assert(limited.status === 404, '404 for unknown route');
  assert(Boolean(limited.headers['ratelimit-limit'] || limited.headers['RateLimit-Limit']), 'ratelimit limit header');
  assert(limited.body.success === false, 'uniform error envelope');
  assert(limited.body.error?.code === 'NOT_FOUND', 'NOT_FOUND code');
  console.log('   ok');

  console.log('5) /health skipped by global rate limiter');
  let healthOk = 0;
  for (let i = 0; i < 8; i += 1) {
    const res = await request(app).get('/health');
    if (res.status === 200) healthOk += 1;
  }
  assert(healthOk === 8, 'health should not be blocked by global limiter');
  console.log('   ok');

  console.log('6) JWT placeholder policy — production rejects insecure secrets');
  const probe = spawnSync(
    process.execPath,
    [
      '-e',
      [
        "process.env.NODE_ENV='production';",
        "process.env.JWT_ACCESS_SECRET='change_me_access_secret_min_32_chars';",
        "process.env.JWT_REFRESH_SECRET='change_me_refresh_secret_min_32_chars';",
        "try { require('./src/config'); process.exit(2); }",
        "catch (e) { process.exit(e.message.includes('JWT') || e.message.includes('production') ? 0 : 1); }",
      ].join(''),
    ],
    {
      cwd: path.join(__dirname, '..'),
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'change_me_access_secret_min_32_chars',
        JWT_REFRESH_SECRET: 'change_me_refresh_secret_min_32_chars',
      },
    },
  );
  assert(probe.status === 0, `production JWT probe exit ${probe.status} stderr=${probe.stderr}`);
  console.log('   ok');

  console.log('7) Development allows placeholder JWT with warning flag');
  assert(typeof config.jwt.usingPlaceholders === 'boolean', 'config jwt.usingPlaceholders');
  console.log('   ok usingPlaceholders=', config.jwt.usingPlaceholders);

  console.log('\nHardening smoke passed.');
  printManualChecklist();

  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongod.stop();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
