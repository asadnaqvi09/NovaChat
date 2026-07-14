import {
  sendCallOffer,
  sendCallAnswer,
  sendCallCandidate,
} from '../socket/callsSocket';
import { getWebrtcModule, isWebrtcAvailable } from './webrtcAvailability';

const DEFAULT_VIDEO = {
  facingMode: 'user',
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 30 },
};

function normalizeSdp(sdp, fallbackType) {
  if (!sdp) return null;
  if (typeof sdp === 'string') return { type: fallbackType, sdp };
  if (sdp.type && sdp.sdp) return { type: sdp.type, sdp: sdp.sdp };
  return null;
}

function createSession() {
  let pc = null;
  let localStream = null;
  let remoteStream = null;
  let callId = null;
  let localUserId = null;
  let remoteUserId = null;
  let isInitiator = false;
  let isVideo = false;
  let makingOffer = false;
  let polite = false;
  let disposed = false;
  let pendingCandidates = [];

  const listeners = {
    onLocalStream: new Set(),
    onRemoteStream: new Set(),
    onConnectionState: new Set(),
    onError: new Set(),
  };

  function emit(kind, payload) {
    listeners[kind]?.forEach((fn) => {
      try {
        fn(payload);
      } catch {
        /* ignore */
      }
    });
  }

  function on(kind, fn) {
    listeners[kind]?.add(fn);
    return () => listeners[kind]?.delete(fn);
  }

  function getAudioTrack() {
    return localStream?.getAudioTracks?.()?.[0] || null;
  }

  function getVideoTrack() {
    return localStream?.getVideoTracks?.()?.[0] || null;
  }

  function isForThisPeer(signal) {
    if (!signal) return false;
    if (signal.fromUserId && localUserId && String(signal.fromUserId) === String(localUserId)) {
      return false;
    }
    if (
      signal.targetUserId &&
      localUserId &&
      String(signal.targetUserId) !== String(localUserId)
    ) {
      return false;
    }
    if (
      signal.fromUserId &&
      remoteUserId &&
      String(signal.fromUserId) !== String(remoteUserId)
    ) {
      return false;
    }
    return true;
  }

  async function flushPendingCandidates() {
    if (!pc?.remoteDescription || !pendingCandidates.length) return;
    const queued = pendingCandidates.splice(0, pendingCandidates.length);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(candidate);
      } catch (error) {
        emit('onError', { code: 'ICE_ADD_FAILED', message: error.message });
      }
    }
  }

  async function ensureLocalMedia(webrtc) {
    if (localStream) return localStream;
    localStream = await webrtc.mediaDevices.getUserMedia({
      audio: true,
      video: isVideo ? DEFAULT_VIDEO : false,
    });
    emit('onLocalStream', localStream);
    return localStream;
  }

  function attachLocalTracks() {
    if (!pc || !localStream) return;
    localStream.getTracks().forEach((track) => {
      const already = pc
        .getSenders()
        .some((sender) => sender.track && sender.track.id === track.id);
      if (!already) {
        pc.addTrack(track, localStream);
      }
    });
  }

  function bindPeerEvents(webrtc) {
    pc.onicecandidate = (event) => {
      if (!event.candidate || disposed || !callId || !remoteUserId) return;
      const candidate = event.candidate.toJSON
        ? event.candidate.toJSON()
        : event.candidate;
      sendCallCandidate({
        callId,
        targetUserId: remoteUserId,
        candidate,
      }).catch((error) => {
        emit('onError', { code: 'CANDIDATE_SEND_FAILED', message: error.message });
      });
    };

    pc.ontrack = (event) => {
      if (disposed) return;
      if (event.streams?.[0]) {
        remoteStream = event.streams[0];
      } else {
        if (!remoteStream) {
          remoteStream = new webrtc.MediaStream();
        }
        remoteStream.addTrack(event.track);
      }
      emit('onRemoteStream', remoteStream);
    };

    pc.onconnectionstatechange = () => {
      if (disposed || !pc) return;
      emit('onConnectionState', pc.connectionState);
      if (pc.connectionState === 'failed') {
        emit('onError', {
          code: 'PEER_CONNECTION_FAILED',
          message: 'Call media connection failed',
        });
      }
    };
  }

  async function createAndSendOffer() {
    if (!pc || disposed || makingOffer) return;
    makingOffer = true;
    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: isVideo,
      });
      await pc.setLocalDescription(offer);
      await sendCallOffer({
        callId,
        targetUserId: remoteUserId,
        sdp: {
          type: pc.localDescription.type,
          sdp: pc.localDescription.sdp,
        },
      });
    } catch (error) {
      emit('onError', { code: 'OFFER_FAILED', message: error.message });
    } finally {
      makingOffer = false;
    }
  }

  async function handleOffer(payload) {
    const desc = normalizeSdp(payload?.sdp, 'offer');
    if (!pc || !desc || disposed) return;

    const offerCollision = makingOffer || pc.signalingState !== 'stable';
    if (offerCollision && !polite) return;

    try {
      if (payload.fromUserId && !remoteUserId) {
        remoteUserId = String(payload.fromUserId);
      }
      await pc.setRemoteDescription(desc);
      await flushPendingCandidates();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await sendCallAnswer({
        callId,
        targetUserId: remoteUserId || payload.fromUserId,
        sdp: {
          type: pc.localDescription.type,
          sdp: pc.localDescription.sdp,
        },
      });
    } catch (error) {
      emit('onError', { code: 'ANSWER_FAILED', message: error.message });
    }
  }

  async function handleAnswer(payload) {
    const desc = normalizeSdp(payload?.sdp, 'answer');
    if (!pc || !desc || disposed) return;
    try {
      if (pc.signalingState === 'have-local-offer') {
        await pc.setRemoteDescription(desc);
        await flushPendingCandidates();
      }
    } catch (error) {
      emit('onError', { code: 'ANSWER_APPLY_FAILED', message: error.message });
    }
  }

  async function handleCandidate(payload) {
    if (!pc || disposed || !payload?.candidate) return;
    try {
      const webrtc = getWebrtcModule();
      const candidate = new webrtc.RTCIceCandidate(payload.candidate);
      if (!pc.remoteDescription) {
        pendingCandidates.push(candidate);
        return;
      }
      await pc.addIceCandidate(candidate);
    } catch (error) {
      emit('onError', { code: 'ICE_ADD_FAILED', message: error.message });
    }
  }

  async function handleSignal(signal) {
    if (!isForThisPeer(signal) || disposed) return;
    switch (signal.kind) {
      case 'offer':
        await handleOffer(signal);
        break;
      case 'answer':
        await handleAnswer(signal);
        break;
      case 'candidate':
        await handleCandidate(signal);
        break;
      default:
        break;
    }
  }

  async function start(options) {
    if (!isWebrtcAvailable()) {
      const err = new Error('WebRTC module unavailable');
      err.code = 'WEBRTC_UNAVAILABLE';
      throw err;
    }

    await stop();
    disposed = false;

    const webrtc = getWebrtcModule();
    callId = String(options.callId);
    localUserId = options.localUserId ? String(options.localUserId) : null;
    remoteUserId = options.remoteUserId ? String(options.remoteUserId) : null;
    isInitiator = Boolean(options.isInitiator);
    polite = !isInitiator;
    isVideo = Boolean(options.isVideo);
    pendingCandidates = [];

    const iceServers = options.iceServers?.length
      ? options.iceServers
      : [{ urls: 'stun:stun.l.google.com:19302' }];

    pc = new webrtc.RTCPeerConnection({ iceServers });
    bindPeerEvents(webrtc);

    try {
      await ensureLocalMedia(webrtc);
    } catch (error) {
      emit('onError', {
        code: 'MEDIA_PERMISSION_DENIED',
        message: error.message || 'Microphone or camera permission denied',
      });
      await stop();
      throw error;
    }

    if (disposed) return;
    attachLocalTracks();

    if (isInitiator) {
      await createAndSendOffer();
    }
  }

  function setMuted(muted) {
    const track = getAudioTrack();
    if (track) track.enabled = !muted;
  }

  function setCameraOff(cameraOff) {
    const track = getVideoTrack();
    if (track) track.enabled = !cameraOff;
  }

  function switchCamera() {
    const track = getVideoTrack();
    if (!track || typeof track._switchCamera !== 'function') return;
    try {
      track._switchCamera();
    } catch (error) {
      emit('onError', { code: 'CAMERA_SWITCH_FAILED', message: error.message });
    }
  }

  async function stop() {
    disposed = true;
    pendingCandidates = [];

    if (localStream) {
      localStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          /* ignore */
        }
      });
    }

    if (pc) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
      } catch {
        /* ignore */
      }
    }

    pc = null;
    localStream = null;
    remoteStream = null;
    callId = null;
    localUserId = null;
    remoteUserId = null;
    makingOffer = false;
  }

  return {
    start,
    stop,
    handleSignal,
    setMuted,
    setCameraOff,
    switchCamera,
    on,
    getLocalStream: () => localStream,
    getRemoteStream: () => remoteStream,
  };
}

let sharedSession = null;

export function getWebrtcSession() {
  if (!sharedSession) {
    sharedSession = createSession();
  }
  return sharedSession;
}

export async function stopWebrtcSession() {
  if (sharedSession) {
    await sharedSession.stop();
  }
}

export default {
  getWebrtcSession,
  stopWebrtcSession,
  isWebrtcAvailable,
};
