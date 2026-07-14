const PUSH_TYPES = {
  MESSAGE: 'message',
  CALL: 'call',
  STATUS: 'status',
};

const DEEP_LINK = {
  chat: (chatId) => `novachat://chat/${chatId}`,
  call: (callId) => `novachat://call/${callId}`,
  status: (userId) => `novachat://status/${userId}`,
};

const MESSAGE_PUSH_BURST_MAX = 60;
const MESSAGE_PUSH_BURST_WINDOW_MS = 60 * 1000;

module.exports = {
  PUSH_TYPES,
  DEEP_LINK,
  MESSAGE_PUSH_BURST_MAX,
  MESSAGE_PUSH_BURST_WINDOW_MS,
};
