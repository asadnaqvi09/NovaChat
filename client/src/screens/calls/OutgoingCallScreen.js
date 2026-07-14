import React, { useEffect, useMemo } from 'react';
import { View, Text, StatusBar } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { clearCall, setCallStatus } from '../../store/slices/callSlice';
import Avatar from '../../components/ui/Avatar';
import CallControls from '../../components/calls/CallControls';
import { endCallSocket, joinCallRoom } from '../../services/socket/callsSocket';
import { usePatchCallMutation } from '../../store/api/callsApi';

export default function OutgoingCallScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const activeCall = useAppSelector((s) => s.call.activeCall);
  const callStatus = useAppSelector((s) => s.call.callStatus);
  const myUserId = useAppSelector((s) => s.auth.user?.id);
  const [patchCall] = usePatchCallMutation();

  const call = activeCall || route.params?.call || null;
  const callId = call?.id || route.params?.callId;

  useEffect(() => {
    if (callId) {
      joinCallRoom(callId).catch(() => {});
    }
  }, [callId]);

  useEffect(() => {
    if (callStatus === 'connected' && callId) {
      if (call?.scope === 'group') {
        navigation.replace('GroupCall', { callId });
      } else {
        navigation.replace('ActiveCall', { callId, video: call?.type === 'video' });
      }
    }
  }, [call, callId, callStatus, navigation]);

  const peer = useMemo(() => {
    const participants = call?.participants || [];
    const other =
      participants.find((p) => String(p.userId) !== String(myUserId)) || participants[0];
    return other?.user || {
      displayName: route.params?.peerName || 'Calling…',
      avatarColor: '#16A34A',
      avatarUrl: null,
    };
  }, [call, myUserId, route.params?.peerName]);

  async function handleEnd() {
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
      <View className="flex-1 items-center justify-center px-8">
        <Text className="mb-8 text-sm font-medium uppercase tracking-widest text-white/50">
          Calling
        </Text>
        <Avatar
          name={peer.displayName}
          color={peer.avatarColor || '#16A34A'}
          uri={peer.avatarUrl}
          size={104}
        />
        <Text className="mt-6 text-center text-3xl font-extrabold text-white">
          {peer.displayName}
        </Text>
        <Text className="mt-2 text-base text-white/60">
          {callStatus === 'connecting' ? 'Connecting…' : 'Ringing…'}
        </Text>
      </View>
      <CallControls onEnd={handleEnd} onToggleMute={() => {}} onToggleSpeaker={() => {}} />
    </View>
  );
}
