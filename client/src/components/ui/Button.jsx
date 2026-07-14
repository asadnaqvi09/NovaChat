import React from 'react';
import { Pressable, Text, ActivityIndicator, View } from 'react-native';

export default function Button({
  label,
  onPress,
  disabled = false,
  loading = false,
  variant = 'primary',
  className = '',
}) {
  const isDisabled = disabled || loading;

  if (variant === 'ghost') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        disabled={isDisabled}
        className={`items-center py-3 active:opacity-70 ${isDisabled ? 'opacity-60' : ''} ${className}`}
      >
        <Text className="text-sm font-semibold text-nova-green">{label}</Text>
      </Pressable>
    );
  }

  if (variant === 'outline') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        disabled={isDisabled}
        className={`h-12 w-full items-center justify-center rounded-cta border-[1.5px] border-black/10 active:bg-light-surface dark:border-white/10 ${isDisabled ? 'opacity-60' : ''} ${className}`}
      >
        {loading ? (
          <ActivityIndicator color="#6B7280" />
        ) : (
          <Text className="text-[15px] font-medium text-light-text-2 dark:text-dark-text-2">
            {label}
          </Text>
        )}
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={isDisabled}
      className={`w-full overflow-hidden rounded-cta active:opacity-90 ${className}`}
    >
      <View
        className={`h-14 items-center justify-center rounded-cta ${
          isDisabled ? 'bg-light-text-3' : 'bg-nova-green-dark'
        }`}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text className="text-base font-semibold tracking-tight text-white">{label}</Text>
        )}
      </View>
    </Pressable>
  );
}
