import React, { useMemo } from 'react';
import { View, Text } from 'react-native';
import Avatar from '../ui/Avatar';
import { getWebrtcModule } from '../../services/calls/webrtcAvailability';

export default function ParticipantTile({
  name = 'User',
  color = '#16A34A',
  uri,
  isActive = false,
  isSelf = false,
  stream = null,
  showVideo = false,
  connectionState = null,
}) {
  const RTCView = useMemo(() => getWebrtcModule()?.RTCView || null, []);
  const streamUrl = stream && typeof stream.toURL === 'function' ? stream.toURL() : null;
  const showStream = Boolean(showVideo && RTCView && streamUrl);

  return (
    <View
      className="m-1 flex-1 overflow-hidden rounded-2xl bg-[#1C2029]"
      style={{
        minHeight: 140,
        borderWidth: isActive ? 2 : 0,
        borderColor: isActive ? '#22C55E' : 'transparent',
      }}
    >
      {showStream ? (
        <RTCView
          streamURL={streamUrl}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          objectFit="cover"
          mirror={isSelf}
          zOrder={0}
        />
      ) : null}

      <View className="flex-1 items-center justify-center p-3">
        {!showStream ? (
          <Avatar name={name} color={color} uri={uri} size={56} />
        ) : null}
        <Text
          className={`text-center text-sm font-semibold text-white ${showStream ? 'mt-auto rounded-full bg-black/45 px-2 py-1' : 'mt-3'}`}
          numberOfLines={1}
        >
          {name}
          {isSelf ? ' (you)' : ''}
        </Text>
        {connectionState &&
        connectionState !== 'connected' &&
        connectionState !== 'completed' &&
        !isSelf ? (
          <Text className="mt-1 text-center text-[11px] text-white/50">
            {connectionState === 'failed' ? 'Reconnecting…' : 'Connecting…'}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
