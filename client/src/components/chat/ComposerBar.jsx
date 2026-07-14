import React, { useState } from 'react';
import { View, TextInput, Pressable } from 'react-native';
import { Send, Mic, Plus } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../app/providers/ThemeProvider';
import ReplyQuote from './ReplyQuote';

export default function ComposerBar({
  onSend,
  disabled = false,
  placeholder = 'Message',
  replyTo = null,
  onClearReply,
  onTypingChange,
  onPressAttach,
  onPressMic,
  recordingActive = false,
}) {
  const insets = useSafeAreaInsets();
  const { colors: theme, isDark } = useTheme();
  const [text, setText] = useState('');
  const canSend = text.trim().length > 0 && !disabled;

  function handleChangeText(value) {
    setText(value);
    if (disabled) return;
    if (value.trim().length > 0) onTypingChange?.(true);
    else onTypingChange?.(false);
  }

  function handleSend() {
    const value = text.trim();
    if (!value || disabled) return;
    setText('');
    onTypingChange?.(false);
    onSend?.(value, { replyToMessageId: replyTo?.id || null });
  }

  if (recordingActive) {
    return (
      <View
        className="border-t border-black/5 bg-light-bg px-2 pt-2 dark:border-white/5 dark:bg-dark-bg"
        style={{ paddingBottom: Math.max(insets.bottom, 10), opacity: 0 }}
        pointerEvents="none"
      />
    );
  }

  return (
    <View
      className="border-t border-black/5 bg-light-bg px-2 pt-2 dark:border-white/5 dark:bg-dark-bg"
      style={{ paddingBottom: Math.max(insets.bottom, 10) }}
    >
      {replyTo ? (
        <View className="mb-2 px-2">
          <ReplyQuote replyTo={replyTo} onClear={onClearReply} />
        </View>
      ) : null}

      <View className="min-h-[52px] flex-row items-end gap-2">
        <Pressable
          accessibilityLabel="Attach photo"
          onPress={onPressAttach}
          disabled={disabled || !onPressAttach}
          className={`mb-1 h-11 w-11 items-center justify-center ${
            disabled || !onPressAttach ? 'opacity-40' : 'opacity-100'
          }`}
        >
          <Plus size={22} color={theme.textSecondary} strokeWidth={2} />
        </Pressable>

        <View className="min-h-[44px] max-h-28 flex-1 justify-center rounded-[22px] bg-light-surface px-4 py-2 dark:bg-dark-surface">
          <TextInput
            value={text}
            onChangeText={handleChangeText}
            placeholder={placeholder}
            placeholderTextColor={theme.textTertiary}
            multiline
            editable={!disabled}
            className="max-h-24 py-2 text-[15px] text-light-text dark:text-dark-text"
            style={{ color: isDark ? '#F9FAFB' : '#0B0D10' }}
          />
        </View>

        {canSend ? (
          <Pressable
            accessibilityLabel="Send message"
            onPress={handleSend}
            className="mb-1 h-11 w-11 items-center justify-center rounded-full bg-nova-green-dark active:opacity-90"
          >
            <Send size={18} color="#FFFFFF" strokeWidth={2.4} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityLabel="Record voice note"
            onPress={onPressMic}
            disabled={disabled || !onPressMic}
            className={`mb-1 h-11 w-11 items-center justify-center ${
              disabled || !onPressMic ? 'opacity-40' : 'opacity-100'
            }`}
          >
            <Mic size={22} color={theme.textSecondary} strokeWidth={2} />
          </Pressable>
        )}
      </View>
    </View>
  );
}
