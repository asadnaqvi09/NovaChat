import { io } from 'socket.io-client';
import { SOCKET_URL } from '../../constants/config';
import SOCKET_EVENTS from './socketEvents';

let callsSocket = null;
let listenersBound = false;

const handlers = {
  onIncoming: new Set(),
  onAccept: new Set(),
  onOffer: new Set(),
  onAnswer: new Set(),
  onCandidate: new Set(),
  onEnd: new Set(),
  onConnect: new Set(),
  onDisconnect: new Set(),
};

function notify(set, payload) {
  set.forEach((fn) => {
    try {
      fn(payload);
    } catch {
      /* ignore */
    }
  });
}

function bindListeners(socket) {
  if (listenersBound) return;
  listenersBound = true;

  socket.on('connect', () => notify(handlers.onConnect, socket.id));
  socket.on('disconnect', (reason) => notify(handlers.onDisconnect, reason));
  socket.on(SOCKET_EVENTS.CALL_INCOMING, (payload) => notify(handlers.onIncoming, payload));
  socket.on(SOCKET_EVENTS.CALL_ACCEPT, (payload) => notify(handlers.onAccept, payload));
  socket.on(SOCKET_EVENTS.CALL_OFFER, (payload) => notify(handlers.onOffer, payload));
  socket.on(SOCKET_EVENTS.CALL_ANSWER, (payload) => notify(handlers.onAnswer, payload));
  socket.on(SOCKET_EVENTS.CALL_CANDIDATE, (payload) => notify(handlers.onCandidate, payload));
  socket.on(SOCKET_EVENTS.CALL_END, (payload) => notify(handlers.onEnd, payload));
}

export function connectCallsSocket(accessToken) {
  if (!accessToken) return null;

  if (callsSocket?.connected && callsSocket.auth?.token === accessToken) {
    return callsSocket;
  }

  if (callsSocket) {
    callsSocket.auth = { token: accessToken };
    if (!callsSocket.connected) callsSocket.connect();
    return callsSocket;
  }

  callsSocket = io(`${SOCKET_URL}/calls`, {
    auth: { token: accessToken },
    transports: ['websocket'],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 30000,
  });

  bindListeners(callsSocket);
  return callsSocket;
}

export function disconnectCallsSocket() {
  if (callsSocket) {
    callsSocket.removeAllListeners();
    callsSocket.disconnect();
    callsSocket = null;
    listenersBound = false;
  }
}

export function getCallsSocket() {
  return callsSocket;
}

function emitWithAck(event, payload, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    if (!callsSocket?.connected) {
      reject(new Error('Calls socket not connected'));
      return;
    }
    const timer = setTimeout(() => reject(new Error(`${event} timed out`)), timeoutMs);
    callsSocket.emit(event, payload, (response) => {
      clearTimeout(timer);
      resolve(response);
    });
  });
}

export async function joinCallRoom(callId) {
  return emitWithAck('call:join', { callId });
}

export async function acceptCallSocket(callId) {
  return emitWithAck('call:accept', { callId });
}

export async function declineCallSocket(callId) {
  return emitWithAck('call:decline', { callId });
}

export async function endCallSocket(callId, reason = 'ended') {
  return emitWithAck('call:end', { callId, reason });
}

export async function sendCallOffer(payload) {
  return emitWithAck(SOCKET_EVENTS.CALL_OFFER, payload);
}

export async function sendCallAnswer(payload) {
  return emitWithAck(SOCKET_EVENTS.CALL_ANSWER, payload);
}

export async function sendCallCandidate(payload) {
  return emitWithAck(SOCKET_EVENTS.CALL_CANDIDATE, payload);
}

export function subscribeCallIncoming(fn) {
  handlers.onIncoming.add(fn);
  return () => handlers.onIncoming.delete(fn);
}

export function subscribeCallAccept(fn) {
  handlers.onAccept.add(fn);
  return () => handlers.onAccept.delete(fn);
}

export function subscribeCallOffer(fn) {
  handlers.onOffer.add(fn);
  return () => handlers.onOffer.delete(fn);
}

export function subscribeCallAnswer(fn) {
  handlers.onAnswer.add(fn);
  return () => handlers.onAnswer.delete(fn);
}

export function subscribeCallCandidate(fn) {
  handlers.onCandidate.add(fn);
  return () => handlers.onCandidate.delete(fn);
}

export function subscribeCallEnd(fn) {
  handlers.onEnd.add(fn);
  return () => handlers.onEnd.delete(fn);
}

export default {
  connectCallsSocket,
  disconnectCallsSocket,
  getCallsSocket,
  joinCallRoom,
  acceptCallSocket,
  declineCallSocket,
  endCallSocket,
  sendCallOffer,
  sendCallAnswer,
  sendCallCandidate,
  subscribeCallIncoming,
  subscribeCallAccept,
  subscribeCallOffer,
  subscribeCallAnswer,
  subscribeCallCandidate,
  subscribeCallEnd,
};
