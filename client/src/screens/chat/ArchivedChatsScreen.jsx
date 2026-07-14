import React from 'react';
import { View, Text, FlatList, Pressable, Alert } from 'react-native';
import { ArrowLeft, Archive } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useListChatsQuery,
  useUnarchiveChatMutation,
} from '../../store/api/chatsApi';
import { useTheme } from '../../app/providers/ThemeProvider';
import ChatListItem from '../../components/chat/ChatListItem';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';

function ChatListSkeleton() {
  return (
    <View className="px-4 pt-2">
      {[0, 1, 2, 3].map((i) => (
        <View key={i} className="h-[72px] flex-row items-center gap-3">
          <View className="h-12 w-12 rounded-full bg-light-surface2 dark:bg-dark-surface2" />
          <View className="flex-1 gap-2">
            <View className="h-4 w-40 rounded bg-light-surface2 dark:bg-dark-surface2" />
            <View className="h-3 w-28 rounded bg-light-surface2 dark:bg-dark-surface2" />
          </View>
        </View>
      ))}
    </View>
  );
}

export default function ArchivedChatsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors: theme } = useTheme();
  const { data, isLoading, isError, refetch, isFetching } = useListChatsQuery({
    filter: 'archived',
  });
  const [unarchiveChat] = useUnarchiveChatMutation();
  const chats = data?.chats || [];

  function openChat(chat) {
    navigation.navigate('Chat', {
      chatId: chat.id,
      title: chat.title,
      peer: chat.peer,
    });
  }

  function showActions(chat) {
    Alert.alert(chat.title || 'Chat', 'Choose an action', [
      {
        text: 'Unarchive',
        onPress: async () => {
          try {
            await unarchiveChat(chat.id).unwrap();
            Toast.show({ type: 'success', text1: 'Chat unarchived' });
          } catch (error) {
            Toast.show({
              type: 'error',
              text1: 'Could not unarchive',
              text2: error?.message || 'Try again.',
            });
          }
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  let body = null;
  if (isLoading) {
    body = <ChatListSkeleton />;
  } else if (isError) {
    body = (
      <ErrorState
        title="Couldn't load archived chats"
        subtitle="Check your connection and try again."
        onRetry={refetch}
      />
    );
  } else if (chats.length === 0) {
    body = (
      <EmptyState
        title="No archived chats"
        subtitle="Long-press a chat on the main list to archive it."
        icon={<Archive size={36} color="#16A34A" strokeWidth={2} />}
      />
    );
  } else {
    body = (
      <FlatList
        data={chats}
        keyExtractor={(item) => item.id}
        refreshing={isFetching && !isLoading}
        onRefresh={refetch}
        renderItem={({ item }) => (
          <ChatListItem chat={item} onPress={openChat} onLongPress={showActions} />
        )}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      />
    );
  }

  return (
    <View className="flex-1 bg-light-bg dark:bg-dark-bg" style={{ paddingTop: insets.top }}>
      <View className="h-[60px] flex-row items-center gap-1 px-2">
        <Pressable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          className="h-11 w-11 items-center justify-center"
        >
          <ArrowLeft size={22} color={theme.text} strokeWidth={2} />
        </Pressable>
        <Text className="text-xl font-bold tracking-tight text-light-text dark:text-dark-text">
          Archived
        </Text>
      </View>
      {body}
    </View>
  );
}
