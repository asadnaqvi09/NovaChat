import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { X } from 'lucide-react-native';

export default function ErrorState({
  title = 'Something went wrong',
  subtitle = 'Check your connection and try again.',
  onRetry,
}) {
  return (
    <View className="flex-1 items-center justify-center px-10">
      <View className="mb-5 h-20 w-20 items-center justify-center rounded-[28px] bg-red-50">
        <X size={36} color="#EF4444" strokeWidth={2.5} />
      </View>
      <Text className="mb-1.5 text-center text-lg font-bold tracking-tight text-light-text dark:text-dark-text">
        {title}
      </Text>
      <Text className="mb-5 text-center text-sm leading-5 text-light-text-2 dark:text-dark-text-2">
        {subtitle}
      </Text>
      {onRetry ? (
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          className="rounded-[14px] bg-nova-green-dark px-7 py-3 active:opacity-90"
        >
          <Text className="text-[15px] font-semibold text-white">Try Again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
