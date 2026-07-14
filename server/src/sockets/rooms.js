function chatRoom(chatId) {
  return `chat:${chatId}`;
}

function userRoom(userId) {
  return `user:${userId}`;
}

function callRoom(callId) {
  return `call:${callId}`;
}

module.exports = { chatRoom, userRoom, callRoom };
