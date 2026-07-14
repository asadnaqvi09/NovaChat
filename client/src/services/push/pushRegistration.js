import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { API_BASE_URL } from '../../constants/config';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

function resolveProjectId() {
  return (
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID ||
    Constants.easConfig?.projectId ||
    Constants.expoConfig?.extra?.eas?.projectId ||
    null
  );
}

async function ensureAndroidChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('messages', {
    name: 'Messages',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#22C55E',
  });
  await Notifications.setNotificationChannelAsync('calls', {
    name: 'Calls',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 500, 250, 500],
    lightColor: '#EF4444',
    sound: 'default',
  });
}

export async function ensureNotificationPermissions() {
  if (!Device.isDevice) {
    return { granted: false, reason: 'simulator' };
  }

  const current = await Notifications.getPermissionsAsync();
  if (current.granted || current.status === 'granted') {
    return { granted: true };
  }

  const requested = await Notifications.requestPermissionsAsync();
  return {
    granted: Boolean(requested.granted || requested.status === 'granted'),
    status: requested.status,
  };
}

export async function getPushToken() {
  const permission = await ensureNotificationPermissions();
  if (!permission.granted) {
    return null;
  }

  await ensureAndroidChannels();

  const projectId = resolveProjectId();
  try {
    const tokenResult = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    return tokenResult?.data || null;
  } catch {
    try {
      const deviceToken = await Notifications.getDevicePushTokenAsync();
      if (typeof deviceToken?.data === 'string') return deviceToken.data;
      if (deviceToken?.data != null) return String(deviceToken.data);
      return null;
    } catch {
      return null;
    }
  }
}

export async function registerPushTokenWithServer({ accessToken, platform } = {}) {
  if (!accessToken) return { registered: false, reason: 'no_auth' };

  try {
    const pushToken = await getPushToken();
    if (!pushToken) {
      return {
        registered: false,
        reason: resolveProjectId() ? 'no_token' : 'missing_eas_project_id',
      };
    }

    const response = await fetch(`${API_BASE_URL}/notifications/token`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        pushToken,
        platform: platform || Platform.OS || 'unknown',
      }),
    });

    const json = await response.json().catch(() => null);
    if (!response.ok || !json?.success) {
      return {
        registered: false,
        reason: json?.error?.code || 'register_failed',
      };
    }

    return { registered: true, pushToken };
  } catch (error) {
    return { registered: false, reason: error?.message || 'register_failed' };
  }
}

export async function clearPushTokenOnServer(accessToken) {
  if (!accessToken) return { cleared: false, reason: 'no_auth' };
  try {
    const response = await fetch(`${API_BASE_URL}/notifications/token`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const json = await response.json().catch(() => null);
    return {
      cleared: Boolean(response.ok && json?.success),
      reason: json?.error?.code,
    };
  } catch (error) {
    return { cleared: false, reason: error?.message || 'clear_failed' };
  }
}

export default {
  ensureNotificationPermissions,
  getPushToken,
  registerPushTokenWithServer,
  clearPushTokenOnServer,
  resolveProjectId,
};
