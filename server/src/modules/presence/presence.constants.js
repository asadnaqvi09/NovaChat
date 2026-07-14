const PRESENCE_GRACE_MS = Number(process.env.PRESENCE_GRACE_MS) || 10_000;
const TYPING_TTL_SECONDS = Number(process.env.TYPING_TTL_SECONDS) || 5;
const RECORDING_TTL_SECONDS = Number(process.env.RECORDING_TTL_SECONDS) || 180;

const PRESENCE_SOCKETS_KEY = (userId) => `presence:sockets:${userId}`;
const TYPING_KEY = (chatId, userId) => `typing:${chatId}:${userId}`;
const RECORDING_KEY = (chatId, userId) => `recording:${chatId}:${userId}`;

module.exports = {
  PRESENCE_GRACE_MS,
  TYPING_TTL_SECONDS,
  RECORDING_TTL_SECONDS,
  PRESENCE_SOCKETS_KEY,
  TYPING_KEY,
  RECORDING_KEY,
};
