import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StatusBar, FlatList } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import {
  clearCall,
  setMuted,
  setCameraOff,
  setSpeakerOn,
} from '../../store/slices/callSlice';
import CallControls from '../../components/calls/CallControls';
import ParticipantTile from '../../components/calls/ParticipantTile';
import { endCallSocket, joinCallRoom } from '../../services/socket/callsSocket';
import { usePatchCallMutation } from '../../store/api/callsApi';
import { useWebrtcGroupCall } from '../../hooks/useWebrtcGroupCall';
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

export default function GroupCallScreen() {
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
  const isVideo = call?.type === 'video';

  const { available, localStream, remoteStreams, connectionStates, sessionActive } =
    useWebrtcGroupCall({
      callId,
      isVideo,
      enabled: Boolean(callId),
    });

  useEffect(() => {
    if (callId) joinCallRoom(callId).catch(() => {});
  }, [callId]);

  useEffect(() => {
    const timer = setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const tiles = useMemo(() => {
    const participants = (call?.participants || []).filter((p) =>
      ['accepted', 'ringing', 'invited'].includes(p.status),
    );
    return participants.map((p) => {
      const id = String(p.userId);
      const isSelf = id === String(myUserId);
      let stream = null;
      if (isSelf) {
        stream = isVideo && !cameraOff ? localStream : null;
      } else {
        stream = remoteStreams.get(id) || null;
      }
      return {
        id,
        name: p.user?.displayName || 'Member',
        color: p.user?.avatarColor || '#16A34A',
        uri: p.user?.avatarUrl,
        isSelf,
        isActive: p.status === 'accepted',
        stream,
        connectionState: isSelf ? 'connected' : connectionStates.get(id) || null,
        showVideo: Boolean(isVideo && available && stream),
      };
    });
  }, [
    call,
    myUserId,
    localStream,
    remoteStreams,
    connectionStates,
    isVideo,
    cameraOff,
    available,
  ]);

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

  return (
    <View className="flex-1 bg-[#0B0D10]" style={{ paddingTop: insets.top }}>
      <StatusBar barStyle="light-content" />
      <View className="items-center px-4 py-3">
        <Text className="text-lg font-bold text-white">Group call</Text>
        <Text className="mt-1 text-sm text-[#22C55E]">{formatElapsed(elapsed)}</Text>
        {available && sessionActive ? (
          <Text className="mt-1 text-xs text-white/40">
            {remoteStreams.size
              ? `${remoteStreams.size + 1} connected`
              : 'Waiting for others…'}
          </Text>
        ) : null}
        {!webrtcReady ? (
          <Text className="mt-2 px-4 text-center text-xs text-white/45">
            Media path needs an EAS / custom dev build with WebRTC. Signaling is live.
          </Text>
        ) : null}
      </View>
      <FlatList
        data={tiles}
        keyExtractor={(item) => item.id}
        numColumns={2}
        contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 24, flexGrow: 1 }}
        renderItem={({ item }) => (
          <ParticipantTile
            name={item.name}
            color={item.color}
            uri={item.uri}
            isSelf={item.isSelf}
            isActive={item.isActive}
            stream={item.stream}
            showVideo={item.showVideo}
            connectionState={item.connectionState}
          />
        )}
        ListEmptyComponent={
          <View className="flex-1 items-center justify-center py-20">
            <Text className="text-white/50">Waiting for participants…</Text>
          </View>
        }
      />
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
