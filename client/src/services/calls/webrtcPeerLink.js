import {
  sendCallOffer,
  sendCallAnswer,
  sendCallCandidate,
} from '../socket/callsSocket';
import { getWebrtcModule } from './webrtcAvailability';

function normalizeSdp(sdp, fallbackType) {
  if (!sdp) return null;
  if (typeof sdp === 'string') return { type: fallbackType, sdp };
  if (sdp.type && sdp.sdp) return { type: sdp.type, sdp: sdp.sdp };
  return null;
}

export function shouldOfferToPeer(localUserId, remoteUserId) {
  return String(localUserId) < String(remoteUserId);
}

export function createPeerLink({
  callId,
  localUserId,
  remoteUserId,
  iceServers,
  isVideo,
  shouldOffer,
  onRemoteStream,
  onConnectionState,
  onError,
}) {
  const webrtc = getWebrtcModule();
  let pc = null;
  let remoteStream = null;
  let makingOffer = false;
  let disposed = false;
  let pendingCandidates = [];
  const polite = !shouldOffer;

  function emitError(code, message) {
    onError?.({ code, message, remoteUserId });
  }

  async function flushPendingCandidates() {
    if (!pc?.remoteDescription || !pendingCandidates.length) return;
    const queued = pendingCandidates.splice(0, pendingCandidates.length);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(candidate);
      } catch (error) {
        emitError('ICE_ADD_FAILED', error.message);
      }
    }
  }

  function attachLocalStream(localStream) {
    if (!pc || !localStream || disposed) return;
    localStream.getTracks().forEach((track) => {
      const already = pc
        .getSenders()
        .some((sender) => sender.track && sender.track.id === track.id);
      if (!already) {
        pc.addTrack(track, localStream);
      }
    });
  }

  function bindEvents() {
    pc.onicecandidate = (event) => {
      if (!event.candidate || disposed) return;
      const candidate = event.candidate.toJSON
        ? event.candidate.toJSON()
        : event.candidate;
      sendCallCandidate({
        callId,
        targetUserId: remoteUserId,
        candidate,
      }).catch((error) => {
        emitError('CANDIDATE_SEND_FAILED', error.message);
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
      onRemoteStream?.(remoteUserId, remoteStream);
    };

    pc.onconnectionstatechange = () => {
      if (disposed || !pc) return;
      onConnectionState?.(remoteUserId, pc.connectionState);
      if (pc.connectionState === 'failed') {
        emitError('PEER_CONNECTION_FAILED', 'Peer media connection failed');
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
      emitError('OFFER_FAILED', error.message);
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
      await pc.setRemoteDescription(desc);
      await flushPendingCandidates();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await sendCallAnswer({
        callId,
        targetUserId: remoteUserId,
        sdp: {
          type: pc.localDescription.type,
          sdp: pc.localDescription.sdp,
        },
      });
    } catch (error) {
      emitError('ANSWER_FAILED', error.message);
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
      emitError('ANSWER_APPLY_FAILED', error.message);
    }
  }

  async function handleCandidate(payload) {
    if (!pc || disposed || !payload?.candidate) return;
    try {
      const candidate = new webrtc.RTCIceCandidate(payload.candidate);
      if (!pc.remoteDescription) {
        pendingCandidates.push(candidate);
        return;
      }
      await pc.addIceCandidate(candidate);
    } catch (error) {
      emitError('ICE_ADD_FAILED', error.message);
    }
  }

  async function handleSignal(signal) {
    if (disposed || !signal) return;
    if (signal.targetUserId && String(signal.targetUserId) !== String(localUserId)) {
      return;
    }
    if (signal.fromUserId && String(signal.fromUserId) !== String(remoteUserId)) {
      return;
    }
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

  async function start(localStream) {
    if (!webrtc) {
      const err = new Error('WebRTC module unavailable');
      err.code = 'WEBRTC_UNAVAILABLE';
      throw err;
    }
    if (pc) return;

    disposed = false;
    pendingCandidates = [];
    pc = new webrtc.RTCPeerConnection({
      iceServers: iceServers?.length
        ? iceServers
        : [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    bindEvents();
    attachLocalStream(localStream);
    if (shouldOffer) {
      await createAndSendOffer();
    }
  }

  async function stop() {
    disposed = true;
    pendingCandidates = [];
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
    remoteStream = null;
    makingOffer = false;
  }

  return {
    remoteUserId: String(remoteUserId),
    start,
    stop,
    handleSignal,
    attachLocalStream,
    getRemoteStream: () => remoteStream,
    getConnectionState: () => pc?.connectionState || 'new',
  };
}

export default {
  createPeerLink,
  shouldOfferToPeer,
};
