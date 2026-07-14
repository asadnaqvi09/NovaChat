import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Pin, BellOff } from 'lucide-react-native';
import Avatar from '../ui/Avatar';
import UnreadBadge from '../ui/UnreadBadge';
import { usePresence, useChatTypingState } from '../../hooks/usePresence';
import { formatChatTime } from '../../utils/formatTime';

export default function ChatListItem({ chat, onPress, onLongPress }) {
  const membership = chat.membership || {};
  const title = chat.title || chat.peer?.displayName || 'Chat';
  const preview = chat.lastMessagePreview || 'No messages yet';
  const timeLabel = formatChatTime(chat.lastMessageAt || chat.createdAt);
  const unread = membership.unreadCount || 0;
  const peerId = chat.peer?.id;
  const presence = usePresence(peerId, chat.peer);
  const { isTyping } = useChatTypingState(chat.id);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open chat with ${title}`}
      onPress={() => onPress?.(chat)}
      onLongPress={() => onLongPress?.(chat)}
      delayLongPress={280}
      className="h-[72px] flex-row items-center gap-3 border-b border-black/5 px-4 active:bg-light-surface dark:border-white/5 dark:active:bg-dark-surface"
    >
      <Avatar
        name={title}
        color={chat.avatarColor || chat.peer?.avatarColor || '#16A34A'}
        uri={chat.avatarUrl || chat.peer?.avatarUrl}
        size={48}
        online={presence.isOnline}
      />

      <View className="min-w-0 flex-1">
        <View className="mb-0.5 flex-row items-center gap-1.5">
          <Text
            numberOfLines={1}
            className="flex-1 text-[17px] font-semibold tracking-tight text-light-text dark:text-dark-text"
          >
            {title}
          </Text>
          <Text className="text-[12px] text-light-text-3 dark:text-dark-text-3">
            {timeLabel}
          </Text>
        </View>

        <View className="flex-row items-center gap-2">
          <Text
            numberOfLines={1}
            className={`min-w-0 flex-1 text-[14px] ${
              isTyping
                ? 'font-medium text-nova-green'
                : unread > 0
                  ? 'font-medium text-light-text dark:text-dark-text'
                  : 'text-light-text-2 dark:text-dark-text-2'
            }`}
          >
            {isTyping ? 'typing…' : preview}
          </Text>

          <View className="flex-row items-center gap-1.5">
            {membership.isPinned ? (
              <Pin size={14} color="#9CA3AF" strokeWidth={2} fill="#9CA3AF" />
            ) : null}
            {membership.isMuted ? <BellOff size={14} color="#9CA3AF" strokeWidth={2} /> : null}
            <UnreadBadge count={unread} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}
