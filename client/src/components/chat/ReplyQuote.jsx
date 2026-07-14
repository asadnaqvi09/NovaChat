import React from 'react';
import { View, Text, Pressable } from 'react-native';

export default function ReplyQuote({ replyTo, mine = false, onClear }) {
  if (!replyTo && !onClear) return null;

  const title = replyTo?.senderName || 'Message';
  const body = replyTo?.deletedForEveryone
    ? 'This message was deleted'
    : replyTo?.text || 'Message';

  return (
    <View
      className={`mb-1.5 overflow-hidden rounded-xl border-l-4 px-2.5 py-1.5 ${
        mine
          ? 'border-white/70 bg-black/10'
          : 'border-nova-green bg-black/5 dark:bg-white/5'
      }`}
    >
      <View className="flex-row items-start justify-between gap-2">
        <View className="min-w-0 flex-1">
          <Text
            numberOfLines={1}
            className={`text-[12px] font-semibold ${
              mine ? 'text-white' : 'text-nova-green-dark'
            }`}
          >
            {title}
          </Text>
          <Text
            numberOfLines={2}
            className={`text-[12px] ${
              mine ? 'text-white/80' : 'text-light-text-2 dark:text-dark-text-2'
            }`}
          >
            {body}
          </Text>
        </View>
        {onClear ? (
          <Pressable accessibilityLabel="Cancel reply" onPress={onClear} hitSlop={8}>
            <Text className={mine ? 'text-white/80' : 'text-light-text-3'}>✕</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
