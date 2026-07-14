import React from 'react';
import { View, Text, Pressable, ScrollView, Alert } from 'react-native';
import {
  Shield,
  Bell,
  HardDrive,
  Smartphone,
  LogOut,
  ChevronRight,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Avatar from '../../components/ui/Avatar';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { clearAuth } from '../../store/slices/authSlice';
import secureStorage from '../../services/storage/secureStorage';
import { useRevokeSessionMutation } from '../../store/api/authApi';
import { useGetMeQuery } from '../../store/api/usersApi';
import { clearPushTokenOnServer } from '../../services/push/pushRegistration';

const ROWS = [
  { key: 'PrivacySettings', label: 'Privacy', Icon: Shield },
  { key: 'NotificationsSettings', label: 'Notifications', Icon: Bell },
  { key: 'StorageSettings', label: 'Storage', Icon: HardDrive },
  { key: 'Sessions', label: 'Sessions', Icon: Smartphone },
];

export default function SettingsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const authUser = useAppSelector((s) => s.auth.user);
  const deviceId = useAppSelector((s) => s.auth.deviceId);
  const accessToken = useAppSelector((s) => s.auth.accessToken);
  const { data } = useGetMeQuery();
  const [revokeSession] = useRevokeSessionMutation();
  const user = data?.user || authUser;

  async function handleLogout() {
    Alert.alert('Log out?', 'You can sign back in with your phone number anytime.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          try {
            await clearPushTokenOnServer(accessToken);
          } catch {
            /* best-effort */
          }
          try {
            if (deviceId) {
              await revokeSession(deviceId).unwrap();
            }
          } catch {
            /* session may already be gone */
          }
          await secureStorage.clearSession();
          dispatch(clearAuth());
        },
      },
    ]);
  }

  return (
    <ScrollView
      className="flex-1 bg-light-bg dark:bg-dark-bg"
      contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
    >
      <Pressable
        onPress={() => navigation.navigate('EditProfile')}
        className="m-4 flex-row items-center gap-3.5 rounded-2xl bg-light-surface p-4 dark:bg-dark-surface"
      >
        <Avatar
          name={user?.displayName || 'User'}
          color={user?.avatarColor || '#16A34A'}
          uri={user?.avatarUrl}
          size={56}
        />
        <View className="flex-1">
          <Text className="mb-1 text-[17px] font-semibold text-light-text dark:text-dark-text">
            {user?.displayName || 'NovaChat user'}
          </Text>
          <Text className="text-sm text-light-text-2 dark:text-dark-text-2" numberOfLines={2}>
            {user?.aboutText || 'Hey there! I am using NovaChat.'}
          </Text>
        </View>
        <ChevronRight size={18} color="#9CA3AF" />
      </Pressable>

      <View className="mt-2">
        {ROWS.map(({ key, label, Icon }) => (
          <Pressable
            key={key}
            onPress={() => navigation.navigate(key)}
            className="flex-row items-center gap-3.5 border-b border-black/5 px-4 py-3.5 dark:border-white/5"
          >
            <View className="h-8 w-8 items-center justify-center rounded-lg bg-nova-green/20">
              <Icon size={17} color="#22C55E" strokeWidth={2} />
            </View>
            <Text className="flex-1 text-[15px] tracking-tight text-light-text dark:text-dark-text">
              {label}
            </Text>
            <ChevronRight size={16} color="#9CA3AF" strokeWidth={2} />
          </Pressable>
        ))}
      </View>

      <Pressable
        onPress={handleLogout}
        className="mt-6 flex-row items-center gap-3.5 border-b border-black/5 px-4 py-3.5 dark:border-white/5"
      >
        <View className="h-8 w-8 items-center justify-center rounded-lg bg-red-100">
          <LogOut size={17} color="#EF4444" strokeWidth={2} />
        </View>
        <Text className="flex-1 text-[15px] text-nova-red">Log out</Text>
      </Pressable>
    </ScrollView>
  );
}
