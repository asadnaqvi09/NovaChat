import React from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { ArrowLeft, Smartphone } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useListSessionsQuery,
  useRevokeSessionMutation,
} from '../../store/api/authApi';
import { useAppDispatch } from '../../store/hooks';
import { clearAuth } from '../../store/slices/authSlice';
import secureStorage from '../../services/storage/secureStorage';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';

function formatLastActive(dateStr) {
  if (!dateStr) return '';
  try {
    return new Date(dateStr).toLocaleString();
  } catch {
    return '';
  }
}

export default function SessionsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { data, isLoading, isError, refetch, isFetching } = useListSessionsQuery();
  const [revokeSession, { isLoading: isRevoking }] = useRevokeSessionMutation();
  const sessions = data?.sessions || [];

  async function handleRevoke(session) {
    Alert.alert(
      'Revoke session?',
      session.isCurrent
        ? 'This will sign you out on this device.'
        : `Sign out ${session.deviceName || session.platform}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: async () => {
            try {
              const result = await revokeSession(session.id).unwrap();
              if (result.isCurrentDevice) {
                await secureStorage.clearSession();
                dispatch(clearAuth());
              } else {
                Toast.show({ type: 'success', text1: 'Session revoked' });
                refetch();
              }
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Could not revoke',
                text2: error?.message || 'Try again.',
              });
            }
          },
        },
      ],
    );
  }

  let body = null;
  if (isLoading) {
    body = (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator size="large" color="#22C55E" />
      </View>
    );
  } else if (isError) {
    body = <ErrorState onRetry={refetch} />;
  } else if (!sessions.length) {
    body = (
      <EmptyState
        title="No active sessions"
        subtitle="Your signed-in devices will appear here."
      />
    );
  } else {
    body = (
      <FlatList
        data={sessions}
        keyExtractor={(item) => item.id}
        refreshing={isFetching}
        onRefresh={refetch}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        renderItem={({ item }) => (
          <View className="flex-row items-center gap-3 border-b border-black/5 px-4 py-3.5 dark:border-white/5">
            <View className="h-9 w-9 items-center justify-center rounded-[10px] bg-nova-green/20">
              <Smartphone size={18} color="#22C55E" strokeWidth={2} />
            </View>
            <View className="flex-1">
              <Text className="mb-0.5 text-[15px] font-semibold text-light-text dark:text-dark-text">
                {item.deviceName || item.platform}
                {item.isCurrent ? ' (this device)' : ''}
              </Text>
              <Text className="text-[13px] text-light-text-2 dark:text-dark-text-2">
                {item.platform} · {formatLastActive(item.lastActiveAt)}
              </Text>
            </View>
            <Pressable onPress={() => handleRevoke(item)} disabled={isRevoking} hitSlop={8}>
              <Text className="text-sm font-semibold text-nova-red">Revoke</Text>
            </Pressable>
          </View>
        )}
      />
    );
  }

  return (
    <View
      className="flex-1 bg-light-bg dark:bg-dark-bg"
      style={{ paddingTop: insets.top }}
    >
      <View className="h-14 flex-row items-center border-b border-black/5 px-2 dark:border-white/5">
        <Pressable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          className="h-11 w-11 items-center justify-center"
        >
          <ArrowLeft size={22} color="#22C55E" strokeWidth={2.5} />
        </Pressable>
        <Text className="flex-1 text-center text-[17px] font-semibold text-light-text dark:text-dark-text">
          Sessions
        </Text>
        <View className="w-11" />
      </View>
      {body}
    </View>
  );
}
