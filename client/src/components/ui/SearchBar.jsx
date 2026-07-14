import React from 'react';
import { View, TextInput, Pressable } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { useTheme } from '../../app/providers/ThemeProvider';

export default function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search',
  autoFocus = false,
  onClear,
  className = '',
}) {
  const { colors: theme } = useTheme();
  const showClear = Boolean(value);

  return (
    <View
      className={`h-12 flex-row items-center rounded-2xl border border-black/10 bg-light-surface px-3 dark:border-white/10 dark:bg-dark-surface ${className}`}
    >
      <Search size={18} color={theme.textTertiary} strokeWidth={2} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textTertiary}
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="never"
        accessibilityLabel="Search"
        className="ml-2 flex-1 text-[16px] text-light-text dark:text-dark-text"
        style={{ paddingVertical: 0 }}
      />
      {showClear ? (
        <Pressable
          accessibilityLabel="Clear search"
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => {
            onChangeText('');
            if (onClear) onClear();
          }}
          className="h-8 w-8 items-center justify-center"
        >
          <X size={16} color={theme.textSecondary} strokeWidth={2} />
        </Pressable>
      ) : null}
    </View>
  );
}
