import React, { useMemo } from 'react';
import { View, Text, Image } from 'react-native';

function initialsFromName(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() || '').join('') || '?';
}

export default function Avatar({
  name,
  color = '#16A34A',
  uri,
  size = 48,
  online = false,
  className = '',
}) {
  const initials = useMemo(() => initialsFromName(name), [name]);
  const fontSize = size * 0.34;
  const onlineSize = Math.max(size * 0.25, 8);

  return (
    <View className={className} style={{ width: size, height: size }}>
      <View
        className="items-center justify-center overflow-hidden"
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        }}
      >
        {uri ? (
          <Image
            source={{ uri }}
            style={{ width: size, height: size, borderRadius: size / 2 }}
          />
        ) : (
          <Text
            className="font-bold tracking-tight text-white"
            style={{ fontSize }}
          >
            {initials}
          </Text>
        )}
      </View>
      {online ? (
        <View
          className="absolute bottom-0.5 right-0.5 border-2 border-white bg-nova-green"
          style={{
            width: onlineSize,
            height: onlineSize,
            borderRadius: onlineSize / 2,
          }}
        />
      ) : null}
    </View>
  );
}
