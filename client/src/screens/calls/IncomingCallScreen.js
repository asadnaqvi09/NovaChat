import React, { useMemo } from 'react';
import { View, Text, StatusBar } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import {
  setActiveCall,
  setCallStatus,
  clearCall,
} from '../../store/slices/callSlice';
import Avatar from '../../components/ui/Avatar';
import IncomingCallActions from '../../components/calls/IncomingCallActions';
import {
  acceptCallSocket,
  declineCallSocket,
  joinCallRoom,
} from '../../services/socket/callsSocket';
import { usePatchCallMutation } from '../../store/api/callsApi';

export default function IncomingCallScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const incomingCall = useAppSelector((s) => s.call.incomingCall);
  const [patchCall] = usePatchCallMutation();

  const call = incomingCall || route.params?.call || null;
  const callId = call?.id || route.params?.callId;

  const peer = useMemo(() => {
    const participants = call?.participants || [];
    const other = participants.find((p) => p.role !== 'caller') || participants[0];
    return other?.user || {
      displayName: call?.scope === 'group' ? 'Group call' : 'Incoming call',
      avatarColor: '#16A34A',
      avatarUrl: null,
    };
  }, [call]);

  async function handleAccept() {
    if (!callId) return;
    try {
      const res = await acceptCallSocket(callId);
      const nextCall = res?.data?.call || call;
      dispatch(setActiveCall(nextCall));
      dispatch(setCallStatus('connected'));
      await joinCallRoom(callId);
      if (nextCall?.scope === 'group') {
        navigation.replace('GroupCall', { callId });
      } else if (nextCall?.type === 'video') {
        navigation.replace('ActiveCall', { callId, video: true });
      } else {
        navigation.replace('ActiveCall', { callId });
      }
    } catch {
      try {
        await patchCall({ callId, action: 'accept' }).unwrap();
        navigation.replace('ActiveCall', { callId });
      } catch {
        /* ignore */
      }
    }
  }

  async function handleDecline() {
    if (!callId) {
      dispatch(clearCall());
      navigation.goBack();
      return;
    }
    try {
      await declineCallSocket(callId);
    } catch {
      try {
        await patchCall({ callId, action: 'decline' }).unwrap();
      } catch {
        /* ignore */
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
          Incoming {call?.type === 'video' ? 'video' : 'voice'} call
        </Text>
        <Avatar
          name={peer.displayName}
          color={peer.avatarColor || '#16A34A'}
          uri={peer.avatarUrl}
          size={104}
        />
        <Text className="mt-6 text-center text-3xl font-extrabold text-white">
          {peer.displayName || 'NovaChat'}
        </Text>
        <Text className="mt-2 text-base text-white/60">
          {call?.scope === 'group' ? 'Group call' : 'NovaChat voice'}
        </Text>
      </View>
      <IncomingCallActions onAccept={handleAccept} onDecline={handleDecline} />
    </View>
  );
}
