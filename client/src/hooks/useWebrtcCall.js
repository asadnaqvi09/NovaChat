import { useEffect, useMemo, useRef, useState } from 'react';
import { Audio } from 'expo-av';
import Toast from 'react-native-toast-message';
import { useAppSelector } from '../store/hooks';
import { useLazyGetIceServersQuery } from '../store/api/callsApi';
import { getWebrtcSession, stopWebrtcSession } from '../services/calls/webrtcSession';
import { isWebrtcAvailable } from '../services/calls/webrtcAvailability';

function resolveRemoteUserId(call, myUserId) {
  const participants = call?.participants || [];
  const other = participants.find((p) => String(p.userId) !== String(myUserId));
  return other?.userId ? String(other.userId) : null;
}

export function useWebrtcCall({ callId, isVideo = false, enabled = true } = {}) {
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
  const [remoteStream, setRemoteStream] = useState(null);
  const [connectionState, setConnectionState] = useState('new');
  const [mediaError, setMediaError] = useState(null);
  const [sessionActive, setSessionActive] = useState(false);

  const processedCountRef = useRef(0);
  const startingRef = useRef(false);

  const available = webrtcReady && isWebrtcAvailable();

  const remoteUserId = useMemo(
    () => resolveRemoteUserId(activeCall, myUserId),
    [activeCall, myUserId],
  );

  const isInitiator = useMemo(() => {
    if (!activeCall?.initiatorId || !myUserId) return false;
    return String(activeCall.initiatorId) === String(myUserId);
  }, [activeCall, myUserId]);

  useEffect(() => {
    if (!enabled || !available || !callId || !myUserId || !remoteUserId) {
      return undefined;
    }

    let cancelled = false;
    const session = getWebrtcSession();

    const unsubLocal = session.on('onLocalStream', (stream) => {
      if (!cancelled) setLocalStream(stream);
    });
    const unsubRemote = session.on('onRemoteStream', (stream) => {
      if (!cancelled) setRemoteStream(stream);
    });
    const unsubState = session.on('onConnectionState', (state) => {
      if (!cancelled) setConnectionState(state);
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
          text1: 'Connection failed',
          text2: 'Could not establish call media. Try again.',
        });
      }
    });

    async function startSession() {
      if (startingRef.current) return;
      startingRef.current = true;
      setMediaError(null);
      try {
        let iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
        try {
          const ice = await getIceServersRef.current().unwrap();
          if (ice?.iceServers?.length) {
            iceServers = ice.iceServers;
          }
        } catch {
          /* fall back to Google STUN */
        }

        if (cancelled) return;

        await session.start({
          callId,
          localUserId: myUserId,
          remoteUserId,
          isInitiator,
          isVideo,
          iceServers,
        });

        if (cancelled) {
          await session.stop();
          return;
        }

        processedCountRef.current = 0;
        setSessionActive(true);
        setLocalStream(session.getLocalStream());
        setRemoteStream(session.getRemoteStream());
      } catch (error) {
        if (!cancelled) {
          setMediaError({
            code: error.code || 'WEBRTC_START_FAILED',
            message: error.message || 'Failed to start call media',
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
      setRemoteStream(null);
      setConnectionState('new');
      processedCountRef.current = 0;
      stopWebrtcSession();
    };
  }, [
    available,
    callId,
    enabled,
    isInitiator,
    isVideo,
    myUserId,
    remoteUserId,
  ]);

  useEffect(() => {
    if (!sessionActive || !enabled) return;
    const session = getWebrtcSession();
    const pending = peerSignals.slice(processedCountRef.current);
    if (!pending.length) return;
    processedCountRef.current = peerSignals.length;
    pending.forEach((signal) => {
      session.handleSignal(signal).catch(() => {});
    });
  }, [enabled, peerSignals, sessionActive]);

  useEffect(() => {
    if (!sessionActive) return;
    getWebrtcSession().setMuted(muted);
  }, [muted, sessionActive]);

  useEffect(() => {
    if (!sessionActive) return;
    getWebrtcSession().setCameraOff(cameraOff);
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
    remoteStream,
    connectionState,
    mediaError,
    sessionActive,
  };
}

export default useWebrtcCall;
