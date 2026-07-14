import React from 'react';
import { View, Text, Pressable, Switch, ScrollView, ActivityIndicator } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorState from '../../components/ui/ErrorState';
import { useGetMeQuery, useUpdateMeMutation } from '../../store/api/usersApi';
import { useAppDispatch } from '../../store/hooks';
import { setUser } from '../../store/slices/authSlice';
import secureStorage from '../../services/storage/secureStorage';
import {
  isE2eEnabled,
  E2E_THREAT_MODEL_LINES,
} from '../../services/crypto/e2eConfig';

const ROWS = [
  {
    key: 'lastSeenVisible',
    title: 'Last seen',
    subtitle: 'Allow others to see when you were last online',
  },
  {
    key: 'profilePhotoVisible',
    title: 'Profile photo',
    subtitle: 'Show your photo on your public profile',
  },
  {
    key: 'aboutVisible',
    title: 'About',
    subtitle: 'Show your bio to other people',
  },
  {
    key: 'readReceiptsEnabled',
    title: 'Read receipts',
    subtitle: 'Send and receive seen ticks',
  },
];

export default function PrivacySettingsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { data, isLoading, isError, refetch } = useGetMeQuery();
  const [updateMe, { isLoading: isSaving }] = useUpdateMeMutation();
  const user = data?.user;

  async function toggleFlag(key, value) {
    try {
      const result = await updateMe({ [key]: value }).unwrap();
      await secureStorage.updateStoredUser(result.user);
      dispatch(setUser(result.user));
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not update privacy',
        text2: error?.message || 'Try again.',
      });
    }
  }

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-light-bg dark:bg-dark-bg">
        <ActivityIndicator size="large" color="#22C55E" />
      </View>
    );
  }

  if (isError || !user) {
    return (
      <View className="flex-1 bg-light-bg dark:bg-dark-bg" style={{ paddingTop: insets.top }}>
        <ErrorState onRetry={refetch} />
      </View>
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
          Privacy
        </Text>
        <View className="w-11" />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        {isE2eEnabled() ? (
          <View className="mx-4 mt-4 mb-2 rounded-2xl bg-light-surface px-4 py-3 dark:bg-dark-surface">
            <Text className="mb-2 text-[15px] font-semibold text-light-text dark:text-dark-text">
              Encryption (showcase mode)
            </Text>
            {E2E_THREAT_MODEL_LINES.map((line) => (
              <Text
                key={line.slice(0, 24)}
                className="mb-2 text-[13px] leading-5 text-light-text-2 dark:text-dark-text-2"
              >
                {line}
              </Text>
            ))}
          </View>
        ) : (
          <View className="mx-4 mt-4 mb-2 rounded-2xl bg-light-surface px-4 py-3 dark:bg-dark-surface">
            <Text className="text-[13px] leading-5 text-light-text-2 dark:text-dark-text-2">
              End-to-end encryption is off. Set EXPO_PUBLIC_E2E_ENABLED=true (and
              server E2E_ENABLED=true) to demo ciphertext for direct and group chats.
            </Text>
          </View>
        )}

        {ROWS.map((row) => (
          <View
            key={row.key}
            className="flex-row items-center gap-3 border-b border-black/5 px-4 py-4 dark:border-white/5"
          >
            <View className="flex-1 pr-3">
              <Text className="mb-1 text-[15px] font-semibold text-light-text dark:text-dark-text">
                {row.title}
              </Text>
              <Text className="text-[13px] leading-5 text-light-text-2 dark:text-dark-text-2">
                {row.subtitle}
              </Text>
            </View>
            <Switch
              value={Boolean(user[row.key])}
              onValueChange={(next) => toggleFlag(row.key, next)}
              disabled={isSaving}
              trackColor={{ false: '#D1D5DB', true: '#86EFAC' }}
              thumbColor={user[row.key] ? '#16A34A' : '#F9FAFB'}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
