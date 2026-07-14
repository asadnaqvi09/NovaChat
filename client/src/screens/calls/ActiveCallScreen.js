import React, { useMemo, useState, useEffect } from 'react';
import { View, Text, StatusBar } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import {
  clearCall,
  setMuted,
  setCameraOff,
  setSpeakerOn,
} from '../../store/slices/callSlice';
import Avatar from '../../components/ui/Avatar';
import CallControls from '../../components/calls/CallControls';
import { endCallSocket, joinCallRoom } from '../../services/socket/callsSocket';
import { usePatchCallMutation } from '../../store/api/callsApi';
import { useWebrtcCall } from '../../hooks/useWebrtcCall';
import { getWebrtcModule } from '../../services/calls/webrtcAvailability';
import { stopAllCallMedia } from '../../services/calls/stopAllCallMedia';

function formatElapsed(seconds) {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0');
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, '0');
  return `${m}:${s}`;
}

function statusLabel(connectionState, sessionActive, available) {
  if (!available) return null;
  if (!sessionActive) return 'Starting media…';
  if (connectionState === 'connecting' || connectionState === 'new') {
    return 'Connecting media…';
  }
  if (connectionState === 'failed') return 'Media reconnecting…';
  return null;
}

export default function ActiveCallScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const activeCall = useAppSelector((s) => s.call.activeCall);
  const muted = useAppSelector((s) => s.call.muted);
  const cameraOff = useAppSelector((s) => s.call.cameraOff);
  const speakerOn = useAppSelector((s) => s.call.speakerOn);
  const webrtcReady = useAppSelector((s) => s.call.webrtcReady);
  const myUserId = useAppSelector((s) => s.auth.user?.id);
  const [patchCall] = usePatchCallMutation();
  const [elapsed, setElapsed] = useState(0);

  const call = activeCall || route.params?.call || null;
  const callId = call?.id || route.params?.callId;
  const isVideo = Boolean(route.params?.video || call?.type === 'video');

  const { available, localStream, remoteStream, connectionState, sessionActive } =
    useWebrtcCall({
      callId,
      isVideo,
      enabled: Boolean(callId),
    });

  const RTCView = useMemo(() => getWebrtcModule()?.RTCView || null, []);

  useEffect(() => {
    if (callId) joinCallRoom(callId).catch(() => {});
  }, [callId]);

  useEffect(() => {
    const timer = setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const peer = useMemo(() => {
    const participants = call?.participants || [];
    const other =
      participants.find((p) => String(p.userId) !== String(myUserId)) || participants[0];
    return other?.user || {
      displayName: 'Connected',
      avatarColor: '#16A34A',
      avatarUrl: null,
    };
  }, [call, myUserId]);

  const mediaHint = statusLabel(connectionState, sessionActive, available);

  async function handleEnd() {
    try {
      await stopAllCallMedia();
    } catch {
      /* ignore */
    }
    if (callId) {
      try {
        await endCallSocket(callId);
      } catch {
        try {
          await patchCall({ callId, action: 'end' }).unwrap();
        } catch {
          /* ignore */
        }
      }
    }
    dispatch(clearCall());
    navigation.goBack();
  }

  const showRemoteVideo = Boolean(isVideo && available && RTCView && remoteStream);
  const showLocalPip = Boolean(isVideo && available && RTCView && localStream && !cameraOff);

  return (
    <View className="flex-1 bg-[#0B0D10]" style={{ paddingTop: insets.top }}>
      <StatusBar barStyle="light-content" />
      <View className="flex-1">
        {showRemoteVideo ? (
          <RTCView
            streamURL={remoteStream.toURL()}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            objectFit="cover"
            mirror={false}
          />
        ) : (
          <View className="flex-1 items-center justify-center px-8">
            {isVideo ? <View className="absolute inset-0 bg-[#16191E]" /> : null}
            <Avatar
              name={peer.displayName}
              color={peer.avatarColor || '#16A34A'}
              uri={peer.avatarUrl}
              size={isVideo ? 72 : 104}
            />
            <Text className="mt-6 text-center text-3xl font-extrabold text-white">
              {peer.displayName}
            </Text>
            <Text className="mt-2 text-base text-[#22C55E]">{formatElapsed(elapsed)}</Text>
            {mediaHint ? (
              <Text className="mt-3 text-center text-sm text-white/55">{mediaHint}</Text>
            ) : null}
            {!webrtcReady ? (
              <Text className="mt-4 px-6 text-center text-xs text-white/45">
                Media path needs an EAS / custom dev build with WebRTC. Signaling is live.
              </Text>
            ) : null}
          </View>
        )}

        {showRemoteVideo ? (
          <View
            className="absolute left-0 right-0 items-center"
            style={{ top: insets.top + 16 }}
            pointerEvents="none"
          >
            <Text className="text-lg font-semibold text-white">{peer.displayName}</Text>
            <Text className="mt-1 text-sm text-[#22C55E]">{formatElapsed(elapsed)}</Text>
            {mediaHint ? (
              <Text className="mt-1 text-xs text-white/60">{mediaHint}</Text>
            ) : null}
          </View>
        ) : null}

        {showLocalPip ? (
          <View
            className="absolute overflow-hidden rounded-2xl border border-white/20"
            style={{
              width: 112,
              height: 160,
              right: 16,
              bottom: 120 + insets.bottom,
              backgroundColor: '#16191E',
            }}
          >
            <RTCView
              streamURL={localStream.toURL()}
              style={{ width: '100%', height: '100%' }}
              objectFit="cover"
              mirror
              zOrder={1}
            />
          </View>
        ) : null}
      </View>

      <CallControls
        muted={muted}
        cameraOff={cameraOff}
        speakerOn={speakerOn}
        showVideoToggle={isVideo}
        onToggleMute={() => dispatch(setMuted(!muted))}
        onToggleCamera={() => dispatch(setCameraOff(!cameraOff))}
        onToggleSpeaker={() => dispatch(setSpeakerOn(!speakerOn))}
        onEnd={handleEnd}
      />
    </View>
  );
}
