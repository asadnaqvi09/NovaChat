import React from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';

export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

export default function ReactionBar({
  reactions = [],
  onSelectEmoji,
  onToggleReaction,
  compact = false,
}) {
  if (compact) {
    if (!reactions.length) return null;
    return (
      <View className="mt-1 flex-row flex-wrap gap-1">
        {reactions.map((item) => (
          <Pressable
            key={item.emoji}
            onPress={() => onToggleReaction?.(item.emoji)}
            className={`flex-row items-center rounded-full px-2 py-0.5 ${
              item.reactedByMe
                ? 'bg-nova-green/20 border border-nova-green/40'
                : 'bg-light-surface2 dark:bg-dark-surface2'
            }`}
          >
            <Text className="text-[13px]">{item.emoji}</Text>
            {item.count > 1 ? (
              <Text className="ml-1 text-[11px] text-light-text-2 dark:text-dark-text-2">
                {item.count}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </View>
    );
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} className="py-1">
      <View className="flex-row gap-2 px-1">
        {QUICK_REACTIONS.map((emoji) => (
          <Pressable
            key={emoji}
            accessibilityLabel={`React ${emoji}`}
            onPress={() => onSelectEmoji?.(emoji)}
            className="h-11 w-11 items-center justify-center rounded-full bg-light-surface dark:bg-dark-surface"
          >
            <Text className="text-[22px]">{emoji}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}
