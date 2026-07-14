import React from 'react';
import {
  View,
  Text,
  Pressable,
  Switch,
  ScrollView,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorState from '../../components/ui/ErrorState';
import {
  useGetNotificationPreferencesQuery,
  useUpdateNotificationPreferencesMutation,
} from '../../store/api/notificationsApi';
import { useAppSelector } from '../../store/hooks';
import {
  ensureNotificationPermissions,
  registerPushTokenWithServer,
} from '../../services/push/pushRegistration';

const ROWS = [
  {
    key: 'messagePushEnabled',
    title: 'Message notifications',
    subtitle: 'Alerts for new messages when you are offline',
  },
  {
    key: 'callPushEnabled',
    title: 'Call notifications',
    subtitle: 'Ring alerts for incoming voice and video calls',
  },
  {
    key: 'showMessagePreview',
    title: 'Show previews',
    subtitle: 'Include message text in notification banners',
  },
];

export default function NotificationsSettingsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const accessToken = useAppSelector((s) => s.auth.accessToken);
  const { data, isLoading, isError, refetch } = useGetNotificationPreferencesQuery();
  const [updatePrefs, { isLoading: isSaving }] = useUpdateNotificationPreferencesMutation();
  const prefs = data?.preferences;

  async function toggleFlag(key, value) {
    if (value) {
      const permission = await ensureNotificationPermissions();
      if (!permission.granted) {
        Toast.show({
          type: 'info',
          text1: 'Permission needed',
          text2: 'Enable notifications in system settings to receive alerts.',
        });
      } else if (accessToken) {
        const registered = await registerPushTokenWithServer({
          accessToken,
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
        });
        if (!registered.registered) {
          Toast.show({
            type: 'info',
            text1: 'Push token pending',
            text2:
              registered.reason === 'missing_eas_project_id'
                ? 'Set EXPO_PUBLIC_EAS_PROJECT_ID (run eas init) for Expo push.'
                : 'Could not register this device for push yet.',
          });
        }
      }
    }

    try {
      await updatePrefs({ [key]: value }).unwrap();
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not update notifications',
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

  if (isError || !prefs) {
    return (
      <View className="flex-1 bg-light-bg dark:bg-dark-bg" style={{ paddingTop: insets.top }}>
        <ErrorState onRetry={refetch} />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-light-bg dark:bg-dark-bg" style={{ paddingTop: insets.top }}>
      <View className="h-14 flex-row items-center border-b border-black/5 px-2 dark:border-white/5">
        <Pressable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          className="h-11 w-11 items-center justify-center"
        >
          <ArrowLeft size={22} color="#22C55E" strokeWidth={2.5} />
        </Pressable>
        <Text className="flex-1 text-center text-[17px] font-semibold text-light-text dark:text-dark-text">
          Notifications
        </Text>
        <View className="w-11" />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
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
              value={Boolean(prefs[row.key])}
              onValueChange={(next) => toggleFlag(row.key, next)}
              disabled={isSaving}
              trackColor={{ false: '#D1D5DB', true: '#86EFAC' }}
              thumbColor={prefs[row.key] ? '#16A34A' : '#F9FAFB'}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
