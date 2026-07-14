import React from 'react';
import { View, Text } from 'react-native';

export default function EmptyState({ title, subtitle, icon }) {
  return (
    <View className="flex-1 items-center justify-center px-10">
      {icon ? (
        <View className="mb-4 h-24 w-24 items-center justify-center rounded-[32px] bg-light-surface dark:bg-dark-surface">
          {icon}
        </View>
      ) : null}
      <Text className="mb-2 text-center text-xl font-bold tracking-tight text-light-text dark:text-dark-text">
        {title}
      </Text>
      {subtitle ? (
        <Text className="max-w-[260px] text-center text-sm leading-5 text-light-text-2 dark:text-dark-text-2">
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}
