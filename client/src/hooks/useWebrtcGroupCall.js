import { useEffect, useMemo, useRef, useState } from 'react';
import { Audio } from 'expo-av';
import Toast from 'react-native-toast-message';
import { useAppSelector } from '../store/hooks';
import { useLazyGetIceServersQuery } from '../store/api/callsApi';
import {
  getWebrtcMeshSession,
  stopWebrtcMeshSession,
} from '../services/calls/webrtcMeshSession';
import { isWebrtcAvailable } from '../services/calls/webrtcAvailability';

function acceptedPeerIds(call, myUserId) {
  return (call?.participants || [])
    .filter((p) => p.status === 'accepted')
    .map((p) => String(p.userId))
    .filter((id) => id && id !== String(myUserId));
}

export function useWebrtcGroupCall({ callId, isVideo = false, enabled = true } = {}) {
  const activeCall = useAppSelector((s) => s.call.activeCall);
  const webrtcReady = useAppSelector((s) => s.call.webrtcReady);
  const myUserId = useAppSelector((s) => s.auth.user?.id);
  const muted = useAppSelector((s) => s.call.muted);
  const cameraOff = useAppSelector((s) => s.call.cameraOff);
  const speakerOn = useAppSelector((s) => s.call.speakerOn);
  const peerSignals = useAppSelector((s) => s.call.peerSignals);
  const [getIceServers] = useLazyGetIceServersQuery();
  const getIceServersRef = useRef(getIceServers);
  getIceServersRef.current = getIceServers;

  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState(() => new Map());
  const [connectionStates, setConnectionStates] = useState(() => new Map());
  const [mediaError, setMediaError] = useState(null);
  const [sessionActive, setSessionActive] = useState(false);

  const processedCountRef = useRef(0);
  const startingRef = useRef(false);

  const available = webrtcReady && isWebrtcAvailable();

  const peerIds = useMemo(
    () => acceptedPeerIds(activeCall, myUserId),
    [activeCall, myUserId],
  );

  const peerIdsKey = peerIds.slice().sort().join(',');

  useEffect(() => {
    if (!enabled || !available || !callId || !myUserId) {
      return undefined;
    }

    let cancelled = false;
    const session = getWebrtcMeshSession();

    const unsubLocal = session.on('onLocalStream', (stream) => {
      if (!cancelled) setLocalStream(stream);
    });
    const unsubRemote = session.on('onRemoteStream', (payload) => {
      if (!cancelled && payload?.remoteStreams) {
        setRemoteStreams(new Map(payload.remoteStreams));
      }
    });
    const unsubState = session.on('onPeerState', (payload) => {
      if (!cancelled && payload?.connectionStates) {
        setConnectionStates(new Map(payload.connectionStates));
      }
    });
    const unsubError = session.on('onError', (error) => {
      if (cancelled) return;
      setMediaError(error);
      if (error?.code === 'MEDIA_PERMISSION_DENIED') {
        Toast.show({
          type: 'error',
          text1: 'Permission needed',
          text2: 'Allow microphone and camera to continue the call.',
        });
      } else if (error?.code === 'PEER_CONNECTION_FAILED') {
        Toast.show({
          type: 'error',
          text1: 'Connection issue',
          text2: 'Could not connect to a participant. Retrying may help.',
        });
      }
    });

    async function startSession() {
      if (startingRef.current) return;
      startingRef.current = true;
      setMediaError(null);
      try {
        let servers = [{ urls: 'stun:stun.l.google.com:19302' }];
        try {
          const ice = await getIceServersRef.current().unwrap();
          if (ice?.iceServers?.length) {
            servers = ice.iceServers;
          }
        } catch {
          /* fall back to Google STUN */
        }

        if (cancelled) return;

        await session.start({
          callId,
          localUserId: myUserId,
          isVideo,
          iceServers: servers,
          peerIds,
        });

        if (cancelled) {
          await session.stop();
          return;
        }

        processedCountRef.current = 0;
        setSessionActive(true);
        setLocalStream(session.getLocalStream());
        setRemoteStreams(session.getRemoteStreams());
        setConnectionStates(session.getConnectionStates());
      } catch (error) {
        if (!cancelled) {
          setMediaError({
            code: error.code || 'WEBRTC_START_FAILED',
            message: error.message || 'Failed to start group call media',
          });
          setSessionActive(false);
        }
      } finally {
        startingRef.current = false;
      }
    }

    startSession();

    return () => {
      cancelled = true;
      unsubLocal();
      unsubRemote();
      unsubState();
      unsubError();
      setSessionActive(false);
      setLocalStream(null);
      setRemoteStreams(new Map());
      setConnectionStates(new Map());
      processedCountRef.current = 0;
      stopWebrtcMeshSession();
    };
  }, [available, callId, enabled, isVideo, myUserId]);

  useEffect(() => {
    if (!sessionActive || !enabled) return;
    getWebrtcMeshSession()
      .syncPeers(peerIds)
      .catch(() => {});
  }, [enabled, peerIdsKey, sessionActive]);

  useEffect(() => {
    if (!sessionActive || !enabled) return;
    const session = getWebrtcMeshSession();
    const pending = peerSignals.slice(processedCountRef.current);
    if (!pending.length) return;
    processedCountRef.current = peerSignals.length;
    pending.forEach((signal) => {
      session.handleSignal(signal).catch(() => {});
    });
  }, [enabled, peerSignals, sessionActive]);

  useEffect(() => {
    if (!sessionActive) return;
    getWebrtcMeshSession().setMuted(muted);
  }, [muted, sessionActive]);

  useEffect(() => {
    if (!sessionActive) return;
    getWebrtcMeshSession().setCameraOff(cameraOff);
  }, [cameraOff, sessionActive]);

  useEffect(() => {
    if (!sessionActive) return;
    let cancelled = false;
    async function applySpeaker() {
      try {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: true,
          playsInSilentModeIOS: true,
          staysActiveInBackground: true,
          shouldDuckAndroid: true,
          playThroughEarpieceAndroid: !speakerOn,
        });
      } catch (error) {
        if (!cancelled) {
          Toast.show({
            type: 'info',
            text1: 'Speaker unavailable',
            text2: error.message || 'Could not change audio route',
          });
        }
      }
    }
    applySpeaker();
    return () => {
      cancelled = true;
    };
  }, [sessionActive, speakerOn]);

  return {
    available,
    localStream,
    remoteStreams,
    connectionStates,
    mediaError,
    sessionActive,
  };
}

export default useWebrtcGroupCall;
