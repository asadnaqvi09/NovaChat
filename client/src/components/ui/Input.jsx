import React, { useState } from 'react';
import { View, Text, TextInput } from 'react-native';
import { useTheme } from '../../app/providers/ThemeProvider';
import { useResponsiveLayout } from '../../utils/responsive';

export default function Input({
  label,
  value,
  onChangeText,
  placeholder,
  prefix,
  error,
  multiline = false,
  maxLength,
  keyboardType = 'default',
  autoFocus = false,
  className = '',
  ...rest
}) {
  const { colors: theme } = useTheme();
  const { isNarrow } = useResponsiveLayout();
  const [focused, setFocused] = useState(false);

  const borderClass = error
    ? 'border-nova-red'
    : focused
      ? 'border-nova-green'
      : 'border-black/10 dark:border-white/10';

  return (
    <View className={className}>
      {label ? (
        <Text className="mb-2 text-[13px] font-medium uppercase tracking-wide text-light-text-3 dark:text-dark-text-3">
          {label}
        </Text>
      ) : null}
      <View
        className={`flex-row items-center rounded-cta border-[1.5px] bg-light-surface px-4 dark:bg-dark-surface ${
          multiline ? 'items-start py-3.5' : ''
        } ${borderClass} ${focused && !error ? 'shadow-sm shadow-nova-green/20' : ''}`}
        style={{
          minHeight: multiline ? (isNarrow ? 72 : 80) : isNarrow ? 48 : 56,
        }}
      >
        {prefix ? (
          <>
            <Text className="min-w-9 text-[15px] font-medium text-light-text-3 dark:text-dark-text-3">
              {prefix}
            </Text>
            <View className="mx-2 h-6 w-px bg-black/10 dark:bg-white/10" />
          </>
        ) : null}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.textTertiary}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          multiline={multiline}
          maxLength={maxLength}
          keyboardType={keyboardType}
          autoFocus={autoFocus}
          className={`flex-1 py-0 font-medium text-light-text dark:text-dark-text ${
            multiline ? 'w-full text-[15px] font-normal' : 'tracking-wide'
          }`}
          style={[
            multiline ? { textAlignVertical: 'top' } : null,
            !multiline ? { fontSize: isNarrow ? 16 : 17 } : null,
          ]}
          {...rest}
        />
      </View>
      {error ? <Text className="mt-1.5 text-xs text-nova-red">{error}</Text> : null}
    </View>
  );
}
