import React from 'react';
import { View, Text, FlatList, Pressable } from 'react-native';
import { ArrowLeft, Star } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useListStarredMessagesQuery } from '../../store/api/messagesApi';
import { useTheme } from '../../app/providers/ThemeProvider';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';

export default function StarredMessagesScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors: theme } = useTheme();
  const { data, isLoading, isError, refetch, isFetching } = useListStarredMessagesQuery();
  const messages = data?.messages || [];

  let body = null;
  if (isLoading) {
    body = (
      <View className="px-4 pt-4">
        {[0, 1, 2, 3].map((i) => (
          <View key={i} className="mb-3 h-16 rounded-2xl bg-light-surface2 dark:bg-dark-surface2" />
        ))}
      </View>
    );
  } else if (isError) {
    body = (
      <ErrorState
        title="Couldn't load starred"
        subtitle="Check your connection and try again."
        onRetry={refetch}
      />
    );
  } else if (messages.length === 0) {
    body = (
      <EmptyState
        title="No starred messages"
        subtitle="Long-press a message in a chat and choose Star."
        icon={<Star size={36} color="#16A34A" strokeWidth={2} />}
      />
    );
  } else {
    body = (
      <FlatList
        data={messages}
        keyExtractor={(item) => item.id}
        refreshing={isFetching && !isLoading}
        onRefresh={refetch}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() =>
              navigation.navigate('Chat', {
                chatId: item.chatId,
                title: 'Chat',
              })
            }
            className="border-b border-black/5 px-4 py-3 dark:border-white/5"
          >
            <Text className="mb-1 text-[12px] font-medium text-nova-green-dark">
              Starred message
            </Text>
            <Text
              numberOfLines={3}
              className="text-[15px] leading-5 text-light-text dark:text-dark-text"
            >
              {item.deletedForEveryone ? 'This message was deleted' : item.text}
            </Text>
          </Pressable>
        )}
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
          Starred
        </Text>
      </View>
      {body}
    </View>
  );
}
