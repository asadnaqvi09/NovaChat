import { getWebrtcModule, isWebrtcAvailable } from './webrtcAvailability';
import { createPeerLink, shouldOfferToPeer } from './webrtcPeerLink';

const MAX_REMOTE_PEERS = 7;

const DEFAULT_VIDEO = {
  facingMode: 'user',
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 30 },
};

function createMeshSession() {
  const peers = new Map();
  let localStream = null;
  let callId = null;
  let localUserId = null;
  let isVideo = false;
  let iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
  let disposed = false;
  let starting = false;

  const remoteStreams = new Map();
  const connectionStates = new Map();

  const listeners = {
    onLocalStream: new Set(),
    onRemoteStream: new Set(),
    onPeerState: new Set(),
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

  async function ensureLocalMedia() {
    if (localStream) return localStream;
    const webrtc = getWebrtcModule();
    localStream = await webrtc.mediaDevices.getUserMedia({
      audio: true,
      video: isVideo ? DEFAULT_VIDEO : false,
    });
    emit('onLocalStream', localStream);
    return localStream;
  }

  function handlePeerRemoteStream(peerId, stream) {
    if (disposed) return;
    if (stream) {
      remoteStreams.set(String(peerId), stream);
    } else {
      remoteStreams.delete(String(peerId));
    }
    emit('onRemoteStream', {
      peerId: String(peerId),
      stream: stream || null,
      remoteStreams: new Map(remoteStreams),
    });
  }

  function handlePeerState(peerId, state) {
    if (disposed) return;
    connectionStates.set(String(peerId), state);
    emit('onPeerState', {
      peerId: String(peerId),
      state,
      connectionStates: new Map(connectionStates),
    });
  }

  function handlePeerError(error) {
    emit('onError', error);
  }

  async function ensurePeer(remoteUserId) {
    const peerId = String(remoteUserId);
    if (!callId || !localUserId || disposed) return null;
    if (peerId === String(localUserId)) return null;
    if (peers.has(peerId)) return peers.get(peerId);
    if (peers.size >= MAX_REMOTE_PEERS) {
      emit('onError', {
        code: 'MESH_PEER_LIMIT',
        message: `Group mesh supports up to ${MAX_REMOTE_PEERS + 1} participants`,
      });
      return null;
    }

    const link = createPeerLink({
      callId,
      localUserId,
      remoteUserId: peerId,
      iceServers,
      isVideo,
      shouldOffer: shouldOfferToPeer(localUserId, peerId),
      onRemoteStream: handlePeerRemoteStream,
      onConnectionState: handlePeerState,
      onError: handlePeerError,
    });

    peers.set(peerId, link);
    connectionStates.set(peerId, 'new');

    const stream = await ensureLocalMedia();
    if (disposed) {
      await link.stop();
      peers.delete(peerId);
      return null;
    }
    await link.start(stream);
    return link;
  }

  async function removePeer(remoteUserId) {
    const peerId = String(remoteUserId);
    const link = peers.get(peerId);
    if (!link) return;
    await link.stop();
    peers.delete(peerId);
    remoteStreams.delete(peerId);
    connectionStates.delete(peerId);
    emit('onRemoteStream', {
      peerId,
      stream: null,
      remoteStreams: new Map(remoteStreams),
    });
    emit('onPeerState', {
      peerId,
      state: 'closed',
      connectionStates: new Map(connectionStates),
    });
  }

  async function syncPeers(peerIds = []) {
    if (disposed || !localUserId) return;
    const wanted = new Set(
      peerIds.map(String).filter((id) => id && id !== String(localUserId)),
    );

    const removals = [];
    peers.forEach((_link, peerId) => {
      if (!wanted.has(peerId)) removals.push(peerId);
    });
    for (const peerId of removals) {
      await removePeer(peerId);
    }

    for (const peerId of wanted) {
      if (!peers.has(peerId)) {
        await ensurePeer(peerId);
      }
    }
  }

  async function handleSignal(signal) {
    if (disposed || !signal?.fromUserId) return;
    const fromUserId = String(signal.fromUserId);
    if (fromUserId === String(localUserId)) return;
    if (
      signal.targetUserId &&
      String(signal.targetUserId) !== String(localUserId)
    ) {
      return;
    }

    let link = peers.get(fromUserId);
    if (!link) {
      link = await ensurePeer(fromUserId);
    }
    if (!link) return;
    await link.handleSignal(signal);
  }

  async function start(options) {
    if (!isWebrtcAvailable()) {
      const err = new Error('WebRTC module unavailable');
      err.code = 'WEBRTC_UNAVAILABLE';
      throw err;
    }
    if (starting) return;
    starting = true;

    try {
      await stop();
      disposed = false;
      callId = String(options.callId);
      localUserId = options.localUserId ? String(options.localUserId) : null;
      isVideo = Boolean(options.isVideo);
      iceServers = options.iceServers?.length
        ? options.iceServers
        : [{ urls: 'stun:stun.l.google.com:19302' }];

      try {
        await ensureLocalMedia();
      } catch (error) {
        emit('onError', {
          code: 'MEDIA_PERMISSION_DENIED',
          message: error.message || 'Microphone or camera permission denied',
        });
        await stop();
        throw error;
      }

      if (disposed) return;
      await syncPeers(options.peerIds || []);
    } finally {
      starting = false;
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

  async function stop() {
    disposed = true;
    const links = Array.from(peers.values());
    peers.clear();
    remoteStreams.clear();
    connectionStates.clear();

    await Promise.all(
      links.map((link) =>
        link.stop().catch(() => {
          /* ignore */
        }),
      ),
    );

    if (localStream) {
      localStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          /* ignore */
        }
      });
    }

    localStream = null;
    callId = null;
    localUserId = null;
  }

  return {
    start,
    stop,
    syncPeers,
    handleSignal,
    setMuted,
    setCameraOff,
    on,
    getLocalStream: () => localStream,
    getRemoteStreams: () => new Map(remoteStreams),
    getConnectionStates: () => new Map(connectionStates),
  };
}

let sharedMesh = null;

export function getWebrtcMeshSession() {
  if (!sharedMesh) {
    sharedMesh = createMeshSession();
  }
  return sharedMesh;
}

export async function stopWebrtcMeshSession() {
  if (sharedMesh) {
    await sharedMesh.stop();
  }
}

export default {
  getWebrtcMeshSession,
  stopWebrtcMeshSession,
  MAX_REMOTE_PEERS,
};
