import React from 'react';
import { View, Text } from 'react-native';

export default function UnreadBadge({ count = 0, className = '' }) {
  if (!count || count < 1) return null;

  const label = count > 99 ? '99+' : String(count);

  return (
    <View
      className={`min-w-[20px] items-center justify-center rounded-full bg-nova-green px-1.5 py-0.5 ${className}`}
    >
      <Text className="text-[10px] font-bold text-white">{label}</Text>
    </View>
  );
}
