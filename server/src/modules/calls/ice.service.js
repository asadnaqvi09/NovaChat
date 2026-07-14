const crypto = require('crypto');
const config = require('../../config');

const DEFAULT_STUN = [{ urls: 'stun:stun.l.google.com:19302' }];

function buildIceServers(userId) {
  const stunUrls = (process.env.STUN_URLS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const iceServers = (stunUrls.length ? stunUrls : DEFAULT_STUN.map((s) => s.urls)).map((urls) => ({
    urls,
  }));

  const turnUrls = (process.env.TURN_URLS || config.turn?.urls || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const turnSecret = process.env.TURN_SECRET || config.turn?.secret || '';
  const ttl = Number(process.env.TURN_TTL_SECONDS || config.turn?.ttlSeconds || 86400);

  if (turnUrls.length && turnSecret) {
    const expiry = Math.floor(Date.now() / 1000) + ttl;
    const username = `${expiry}:${String(userId)}`;
    const credential = crypto.createHmac('sha1', turnSecret).update(username).digest('base64');
    iceServers.push({
      urls: turnUrls,
      username,
      credential,
    });
  }

  return {
    iceServers,
    ttlSeconds: ttl,
  };
}

module.exports = { buildIceServers, DEFAULT_STUN };
