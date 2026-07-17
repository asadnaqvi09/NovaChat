import React, { useEffect, useMemo } from 'react';
import { View, Text, FlatList, Pressable, Alert } from 'react-native';
import { Settings, Plus, Archive, MessageSquare, Search } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useListChatsQuery,
  usePinChatMutation,
  useUnpinChatMutation,
  useArchiveChatMutation,
  useMuteChatMutation,
  useUnmuteChatMutation,
} from '../../store/api/chatsApi';
import { useAppDispatch } from '../../store/hooks';
import { hydrateFromChatPeers } from '../../hooks/usePresence';
import ChatListItem from '../../components/chat/ChatListItem';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';

function ChatListSkeleton() {
  return (
    <View className="px-4 pt-2">
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <View key={i} className="h-[72px] flex-row items-center gap-3">
          <View className="h-12 w-12 rounded-full bg-light-surface2 dark:bg-dark-surface2" />
          <View className="flex-1 gap-2">
            <View className="h-4 w-44 rounded bg-light-surface2 dark:bg-dark-surface2" />
            <View className="h-3 w-56 rounded bg-light-surface2 dark:bg-dark-surface2" />
          </View>
        </View>
      ))}
    </View>
  );
}

export default function ChatsTabScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { data, isLoading, isError, refetch, isFetching } = useListChatsQuery({
    filter: 'active',
  });
  const { data: archivedData } = useListChatsQuery({ filter: 'archived' });

  const [pinChat] = usePinChatMutation();
  const [unpinChat] = useUnpinChatMutation();
  const [archiveChat] = useArchiveChatMutation();
  const [muteChat] = useMuteChatMutation();
  const [unmuteChat] = useUnmuteChatMutation();

  const chats = data?.chats || [];
  const archivedCount = archivedData?.chats?.length || 0;

  useEffect(() => {
    if (data?.chats?.length) {
      hydrateFromChatPeers(dispatch, data.chats);
    }
  }, [dispatch, data?.chats]);

  const pinnedChats = useMemo(
    () => chats.filter((c) => c.membership?.isPinned),
    [chats],
  );
  const regularChats = useMemo(
    () => chats.filter((c) => !c.membership?.isPinned),
    [chats],
  );

  function openChat(chat) {
    navigation.navigate('Chat', {
      chatId: chat.id,
      title: chat.title,
      peer: chat.peer,
    });
  }

  function showChatActions(chat) {
    const membership = chat.membership || {};
    const buttons = [
      {
        text: membership.isPinned ? 'Unpin' : 'Pin',
        onPress: async () => {
          try {
            if (membership.isPinned) {
              await unpinChat(chat.id).unwrap();
              Toast.show({ type: 'success', text1: 'Chat unpinned' });
            } else {
              await pinChat(chat.id).unwrap();
              Toast.show({ type: 'success', text1: 'Chat pinned' });
            }
          } catch (error) {
            Toast.show({
              type: 'error',
              text1: 'Could not update pin',
              text2: error?.message || 'Try again.',
            });
          }
        },
      },
      {
        text: membership.isMuted ? 'Unmute' : 'Mute for 8 hours',
        onPress: async () => {
          try {
            if (membership.isMuted) {
              await unmuteChat(chat.id).unwrap();
              Toast.show({ type: 'success', text1: 'Chat unmuted' });
            } else {
              await muteChat({ chatId: chat.id, durationHours: 8 }).unwrap();
              Toast.show({ type: 'success', text1: 'Chat muted' });
            }
          } catch (error) {
            Toast.show({
              type: 'error',
              text1: 'Could not update mute',
              text2: error?.message || 'Try again.',
            });
          }
        },
      },
      {
        text: 'Archive',
        onPress: async () => {
          try {
            await archiveChat(chat.id).unwrap();
            Toast.show({ type: 'success', text1: 'Chat archived' });
          } catch (error) {
            Toast.show({
              type: 'error',
              text1: 'Could not archive',
              text2: error?.message || 'Try again.',
            });
          }
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ];

    Alert.alert(chat.title || 'Chat', 'Choose an action', buttons);
  }

  const listData = [
    ...(archivedCount > 0
      ? [{ id: '__archived_row__', kind: 'archived' }]
      : []),
    ...pinnedChats.map((c) => ({ ...c, kind: 'chat' })),
    ...(pinnedChats.length > 0 && regularChats.length > 0
      ? [{ id: '__pinned_divider__', kind: 'divider' }]
      : []),
    ...regularChats.map((c) => ({ ...c, kind: 'chat' })),
  ];

  let body = null;
  if (isLoading) {
    body = <ChatListSkeleton />;
  } else if (isError) {
    body = (
      <ErrorState
        title="Couldn't load chats"
        subtitle="Check your connection and try again."
        onRetry={refetch}
      />
    );
  } else if (chats.length === 0 && archivedCount === 0) {
    body = (
      <EmptyState
        title="No chats yet"
        subtitle="Tap + to find a contact and start your first conversation."
        icon={<MessageSquare size={36} color="#16A34A" strokeWidth={2} />}
      />
    );
  } else {
    body = (
      <FlatList
        data={listData}
        keyExtractor={(item) => item.id}
        refreshing={isFetching && !isLoading}
        onRefresh={refetch}
        contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
        renderItem={({ item }) => {
          if (item.kind === 'archived') {
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Archived chats"
                onPress={() => navigation.navigate('ArchivedChats')}
                className="h-14 flex-row items-center gap-3 border-b border-black/5 px-4 active:bg-light-surface dark:border-white/5 dark:active:bg-dark-surface"
              >
                <View className="h-10 w-10 items-center justify-center rounded-full bg-light-surface2 dark:bg-dark-surface2">
                  <Archive size={18} color="#6B7280" strokeWidth={2} />
                </View>
                <Text className="flex-1 text-[16px] font-semibold text-light-text dark:text-dark-text">
                  Archived
                </Text>
                <Text className="text-[13px] text-light-text-2 dark:text-dark-text-2">
                  {archivedCount}
                </Text>
              </Pressable>
            );
          }

          if (item.kind === 'divider') {
            return (
              <View className="border-b border-black/5 px-4 py-2 dark:border-white/5">
                <Text className="text-[11px] font-semibold uppercase tracking-wide text-light-text-3 dark:text-dark-text-3">
                  All chats
                </Text>
              </View>
            );
          }

          return (
            <ChatListItem
              chat={item}
              onPress={openChat}
              onLongPress={showChatActions}
            />
          );
        }}
      />
    );
  }

  return (
    <View
      className="flex-1 bg-light-bg dark:bg-dark-bg"
      style={{ paddingTop: insets.top }}
    >
      <View
        className="flex-row items-center justify-between px-4"
        style={{ height: 56 }}
      >
        <Text className="text-2xl font-bold tracking-tight text-light-text dark:text-dark-text">
          Chats
        </Text>
        <View className="flex-row items-center">
          <Pressable
            accessibilityLabel="Search"
            onPress={() => navigation.navigate('Search')}
            className="h-10 w-10 items-center justify-center"
          >
            <Search size={22} color="#22C55E" strokeWidth={2} />
          </Pressable>
          <Pressable
            accessibilityLabel="Settings"
            onPress={() => navigation.navigate('Settings')}
            className="h-10 w-10 items-center justify-center"
          >
            <Settings size={22} color="#22C55E" strokeWidth={2} />
          </Pressable>
        </View>
      </View>

      {body}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New chat"
        onPress={() => navigation.navigate('ContactPicker')}
        className="absolute bottom-6 right-5 h-14 w-14 items-center justify-center rounded-full bg-nova-green-dark shadow-lg shadow-nova-green/40 active:opacity-90"
        style={{ marginBottom: Math.max(insets.bottom - 8, 0) }}
      >
        <Plus size={28} color="#FFFFFF" strokeWidth={2.5} />
      </Pressable>
    </View>
  );
}
