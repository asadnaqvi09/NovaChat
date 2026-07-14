import React, { useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Phone, PhoneIncoming, PhoneOutgoing, PhoneMissed, Video } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Avatar from '../../components/ui/Avatar';
import { useListCallHistoryQuery } from '../../store/api/callsApi';
import { formatChatTime } from '../../utils/formatTime';

function CallRow({ item, onPress }) {
  const peer =
    item.participants?.find((p) => String(p.userId) !== String(item.initiatorId) && item.direction === 'outgoing')?.user ||
    item.participants?.find((p) => String(p.userId) === String(item.initiatorId))?.user ||
    item.participants?.[0]?.user;

  const title =
    item.scope === 'group'
      ? `Group ${item.type} call`
      : peer?.displayName || 'NovaChat call';

  const isMissed = item.status === 'missed' || item.status === 'declined';
  const Icon =
    item.direction === 'outgoing'
      ? PhoneOutgoing
      : isMissed
        ? PhoneMissed
        : PhoneIncoming;

  const tint = isMissed ? '#EF4444' : '#6B7280';

  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center border-b border-black/5 px-4 py-3 dark:border-white/10"
    >
      <Avatar
        name={title}
        color={peer?.avatarColor || '#16A34A'}
        uri={peer?.avatarUrl}
        size={48}
      />
      <View className="ml-3 flex-1">
        <Text
          className={`text-[17px] font-semibold ${isMissed ? 'text-nova-red' : 'text-light-text dark:text-dark-text'}`}
          numberOfLines={1}
        >
          {title}
        </Text>
        <View className="mt-1 flex-row items-center">
          <Icon size={14} color={tint} />
          <Text className="ml-1.5 text-[13px] text-light-text-2 dark:text-dark-text-2">
            {item.type === 'video' ? 'Video' : 'Voice'}
            {item.startedAt ? ` · ${formatChatTime(item.startedAt)}` : ''}
          </Text>
        </View>
      </View>
      {item.type === 'video' ? (
        <Video size={20} color="#16A34A" />
      ) : (
        <Phone size={20} color="#16A34A" />
      )}
    </Pressable>
  );
}

export default function CallsTabScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { data, isLoading, isError, isFetching, refetch } = useListCallHistoryQuery({
    limit: 50,
  });

  const calls = data?.calls || [];

  const empty = useMemo(() => !isLoading && !isError && calls.length === 0, [
    calls.length,
    isError,
    isLoading,
  ]);

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  return (
    <View
      className="flex-1 bg-light-bg dark:bg-dark-bg"
      style={{ paddingTop: insets.top }}
    >
      <View className="flex-row items-center justify-between px-5 pb-3 pt-2">
        <Text className="text-2xl font-bold text-light-text dark:text-dark-text">Calls</Text>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#16A34A" />
        </View>
      ) : isError ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="mb-3 text-center text-base text-light-text-2 dark:text-dark-text-2">
            Couldn’t load call history
          </Text>
          <Pressable
            onPress={onRefresh}
            className="rounded-2xl bg-nova-green px-5 py-3"
          >
            <Text className="font-semibold text-white">Try Again</Text>
          </Pressable>
        </View>
      ) : empty ? (
        <View className="flex-1 items-center justify-center px-8">
          <Phone size={40} color="#9CA3AF" />
          <Text className="mt-4 text-center text-lg font-semibold text-light-text dark:text-dark-text">
            No calls yet
          </Text>
          <Text className="mt-2 text-center text-sm text-light-text-2 dark:text-dark-text-2">
            Start a voice or video call from any chat.
          </Text>
        </View>
      ) : (
        <FlatList
          data={calls}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl refreshing={isFetching && !isLoading} onRefresh={onRefresh} />
          }
          renderItem={({ item }) => (
            <CallRow
              item={item}
              onPress={() => {
                if (item.chatId) {
                  navigation.navigate('Chat', { chatId: item.chatId });
                }
              }}
            />
          )}
        />
      )}
    </View>
  );
}
