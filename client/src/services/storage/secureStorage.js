import * as SecureStore from 'expo-secure-store';
import syncStorage from './syncStorage';

const KEYS = {
  accessToken: 'novachat.accessToken',
  refreshToken: 'novachat.refreshToken',
  deviceId: 'novachat.deviceId',
  user: 'novachat.user',
};

async function saveSession({ accessToken, refreshToken, deviceId, user }) {
  try {
    const ops = [];
    if (accessToken != null) {
      ops.push(SecureStore.setItemAsync(KEYS.accessToken, accessToken));
    }
    if (refreshToken != null) {
      ops.push(SecureStore.setItemAsync(KEYS.refreshToken, refreshToken));
    }
    if (deviceId != null) {
      ops.push(SecureStore.setItemAsync(KEYS.deviceId, deviceId));
    }
    if (user != null) {
      ops.push(SecureStore.setItemAsync(KEYS.user, JSON.stringify(user)));
    }
    await Promise.all(ops);
  } catch (error) {
    console.warn('[secureStorage] saveSession failed', error?.message);
    throw error;
  }
}

async function loadSession() {
  try {
    const [accessToken, refreshToken, deviceId, userRaw] = await Promise.all([
      SecureStore.getItemAsync(KEYS.accessToken),
      SecureStore.getItemAsync(KEYS.refreshToken),
      SecureStore.getItemAsync(KEYS.deviceId),
      SecureStore.getItemAsync(KEYS.user),
    ]);

    let user = null;
    if (userRaw) {
      try {
        user = JSON.parse(userRaw);
      } catch {
        user = null;
      }
    }

    if (!accessToken && !refreshToken) {
      return null;
    }

    return { accessToken, refreshToken, deviceId, user };
  } catch (error) {
    console.warn('[secureStorage] loadSession failed', error?.message);
    return null;
  }
}

async function clearSession() {
  try {
    await Promise.all([
      SecureStore.deleteItemAsync(KEYS.accessToken),
      SecureStore.deleteItemAsync(KEYS.refreshToken),
      SecureStore.deleteItemAsync(KEYS.deviceId),
      SecureStore.deleteItemAsync(KEYS.user),
      syncStorage.clearLastSyncSeq(),
    ]);
  } catch (error) {
    console.warn('[secureStorage] clearSession failed', error?.message);
  }
}

async function updateStoredUser(user) {
  try {
    if (!user) return;
    await SecureStore.setItemAsync(KEYS.user, JSON.stringify(user));
  } catch (error) {
    console.warn('[secureStorage] updateStoredUser failed', error?.message);
  }
}

export default {
  saveSession,
  loadSession,
  clearSession,
  updateStoredUser,
  KEYS,
};
