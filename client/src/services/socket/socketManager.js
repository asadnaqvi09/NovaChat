import { io } from 'socket.io-client';
import { SOCKET_URL } from '../../constants/config';
import SOCKET_EVENTS from './socketEvents';

let socket = null;
let listenersBound = false;
const handlers = {
  onMessageNew: new Set(),
  onMessageStatus: new Set(),
  onMessageDeleted: new Set(),
  onReactionUpdate: new Set(),
  onPresenceUpdate: new Set(),
  onTypingStart: new Set(),
  onTypingStop: new Set(),
  onRecordingStart: new Set(),
  onRecordingStop: new Set(),
  onGroupMemberAdded: new Set(),
  onGroupMemberRemoved: new Set(),
  onGroupUpdated: new Set(),
  onSyncDelta: new Set(),
  onConnect: new Set(),
  onDisconnect: new Set(),
};

function notify(set, payload) {
  set.forEach((fn) => {
    try {
      fn(payload);
    } catch {
      /* ignore listener errors */
    }
  });
}

function bindCoreListeners(activeSocket) {
  if (listenersBound) return;
  listenersBound = true;

  activeSocket.on('connect', () => notify(handlers.onConnect, activeSocket.id));
  activeSocket.on('disconnect', (reason) => notify(handlers.onDisconnect, reason));
  activeSocket.on(SOCKET_EVENTS.MESSAGE_NEW, (payload) =>
    notify(handlers.onMessageNew, payload),
  );
  activeSocket.on(SOCKET_EVENTS.MESSAGE_STATUS, (payload) =>
    notify(handlers.onMessageStatus, payload),
  );
  activeSocket.on(SOCKET_EVENTS.MESSAGE_DELETED, (payload) =>
    notify(handlers.onMessageDeleted, payload),
  );
  activeSocket.on(SOCKET_EVENTS.REACTION_UPDATE, (payload) =>
    notify(handlers.onReactionUpdate, payload),
  );
  activeSocket.on(SOCKET_EVENTS.REACTION_REMOVE, (payload) =>
    notify(handlers.onReactionUpdate, payload),
  );
  activeSocket.on(SOCKET_EVENTS.PRESENCE_UPDATE, (payload) =>
    notify(handlers.onPresenceUpdate, payload),
  );
  activeSocket.on(SOCKET_EVENTS.TYPING_START, (payload) =>
    notify(handlers.onTypingStart, payload),
  );
  activeSocket.on(SOCKET_EVENTS.TYPING_STOP, (payload) =>
    notify(handlers.onTypingStop, payload),
  );
  activeSocket.on(SOCKET_EVENTS.VOICE_RECORDING_START, (payload) =>
    notify(handlers.onRecordingStart, payload),
  );
  activeSocket.on(SOCKET_EVENTS.VOICE_RECORDING_STOP, (payload) =>
    notify(handlers.onRecordingStop, payload),
  );
  activeSocket.on(SOCKET_EVENTS.GROUP_MEMBER_ADDED, (payload) =>
    notify(handlers.onGroupMemberAdded, payload),
  );
  activeSocket.on(SOCKET_EVENTS.GROUP_MEMBER_REMOVED, (payload) =>
    notify(handlers.onGroupMemberRemoved, payload),
  );
  activeSocket.on(SOCKET_EVENTS.GROUP_UPDATED, (payload) =>
    notify(handlers.onGroupUpdated, payload),
  );
  activeSocket.on(SOCKET_EVENTS.SYNC_DELTA, (payload) =>
    notify(handlers.onSyncDelta, payload),
  );
}

export function connectSocket(accessToken) {
  if (!accessToken) return null;

  if (socket?.connected && socket.auth?.token === accessToken) {
    return socket;
  }

  if (socket) {
    socket.auth = { token: accessToken };
    if (!socket.connected) socket.connect();
    return socket;
  }

  socket = io(SOCKET_URL, {
    auth: { token: accessToken },
    transports: ['websocket'],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 30000,
  });

  bindCoreListeners(socket);
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
    listenersBound = false;
  }
}

export function getSocket() {
  return socket;
}

export function isSocketConnected() {
  return Boolean(socket?.connected);
}

export function emitWithAck(event, payload, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    if (!socket?.connected) {
      reject(new Error('Socket not connected'));
      return;
    }
    const timer = setTimeout(() => reject(new Error(`${event} timed out`)), timeoutMs);
    socket.emit(event, payload, (response) => {
      clearTimeout(timer);
      resolve(response);
    });
  });
}

export function emitFireAndForget(event, payload) {
  if (!socket?.connected) return false;
  socket.emit(event, payload);
  return true;
}

export async function sendMessageSocket(payload) {
  return emitWithAck(SOCKET_EVENTS.MESSAGE_SEND, payload);
}

export async function markDeliveredSocket(payload) {
  return emitWithAck(SOCKET_EVENTS.MESSAGE_DELIVERED, payload);
}

export async function markSeenSocket(payload) {
  return emitWithAck(SOCKET_EVENTS.MESSAGE_SEEN, payload);
}

export async function joinChatRoom(chatId) {
  return emitWithAck(SOCKET_EVENTS.CHAT_JOIN, { chatId });
}

export async function leaveChatRoom(chatId) {
  return emitWithAck(SOCKET_EVENTS.CHAT_LEAVE, { chatId });
}

export function emitTypingStart(chatId) {
  return emitFireAndForget(SOCKET_EVENTS.TYPING_START, { chatId });
}

export function emitTypingStop(chatId) {
  return emitFireAndForget(SOCKET_EVENTS.TYPING_STOP, { chatId });
}

export function emitRecordingStart(chatId) {
  return emitFireAndForget(SOCKET_EVENTS.VOICE_RECORDING_START, { chatId });
}

export function emitRecordingStop(chatId) {
  return emitFireAndForget(SOCKET_EVENTS.VOICE_RECORDING_STOP, { chatId });
}

export async function getPresenceSocket(userId) {
  return emitWithAck(SOCKET_EVENTS.PRESENCE_GET, { userId });
}

export function subscribeMessageNew(fn) {
  handlers.onMessageNew.add(fn);
  return () => handlers.onMessageNew.delete(fn);
}

export function subscribeMessageStatus(fn) {
  handlers.onMessageStatus.add(fn);
  return () => handlers.onMessageStatus.delete(fn);
}

export function subscribeMessageDeleted(fn) {
  handlers.onMessageDeleted.add(fn);
  return () => handlers.onMessageDeleted.delete(fn);
}

export function subscribeReactionUpdate(fn) {
  handlers.onReactionUpdate.add(fn);
  return () => handlers.onReactionUpdate.delete(fn);
}

export function subscribePresenceUpdate(fn) {
  handlers.onPresenceUpdate.add(fn);
  return () => handlers.onPresenceUpdate.delete(fn);
}

export function subscribeTypingStart(fn) {
  handlers.onTypingStart.add(fn);
  return () => handlers.onTypingStart.delete(fn);
}

export function subscribeTypingStop(fn) {
  handlers.onTypingStop.add(fn);
  return () => handlers.onTypingStop.delete(fn);
}

export function subscribeRecordingStart(fn) {
  handlers.onRecordingStart.add(fn);
  return () => handlers.onRecordingStart.delete(fn);
}

export function subscribeRecordingStop(fn) {
  handlers.onRecordingStop.add(fn);
  return () => handlers.onRecordingStop.delete(fn);
}

export function subscribeGroupMemberAdded(fn) {
  handlers.onGroupMemberAdded.add(fn);
  return () => handlers.onGroupMemberAdded.delete(fn);
}

export function subscribeGroupMemberRemoved(fn) {
  handlers.onGroupMemberRemoved.add(fn);
  return () => handlers.onGroupMemberRemoved.delete(fn);
}

export function subscribeGroupUpdated(fn) {
  handlers.onGroupUpdated.add(fn);
  return () => handlers.onGroupUpdated.delete(fn);
}

export function subscribeSyncDelta(fn) {
  handlers.onSyncDelta.add(fn);
  return () => handlers.onSyncDelta.delete(fn);
}

export function subscribeConnect(fn) {
  handlers.onConnect.add(fn);
  return () => handlers.onConnect.delete(fn);
}

export function subscribeDisconnect(fn) {
  handlers.onDisconnect.add(fn);
  return () => handlers.onDisconnect.delete(fn);
}

export default {
  connectSocket,
  disconnectSocket,
  getSocket,
  isSocketConnected,
  sendMessageSocket,
  markDeliveredSocket,
  markSeenSocket,
  joinChatRoom,
  leaveChatRoom,
  emitTypingStart,
  emitTypingStop,
  emitRecordingStart,
  emitRecordingStop,
  getPresenceSocket,
  subscribeMessageNew,
  subscribeMessageStatus,
  subscribeMessageDeleted,
  subscribeReactionUpdate,
  subscribePresenceUpdate,
  subscribeTypingStart,
  subscribeTypingStop,
  subscribeRecordingStart,
  subscribeRecordingStop,
  subscribeGroupMemberAdded,
  subscribeGroupMemberRemoved,
  subscribeGroupUpdated,
  subscribeSyncDelta,
  subscribeConnect,
  subscribeDisconnect,
};
