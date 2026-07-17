import kvStorage from './kvStorage';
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
      ops.push(kvStorage.setItem(KEYS.accessToken, accessToken));
    }
    if (refreshToken != null) {
      ops.push(kvStorage.setItem(KEYS.refreshToken, refreshToken));
    }
    if (deviceId != null) {
      ops.push(kvStorage.setItem(KEYS.deviceId, deviceId));
    }
    if (user != null) {
      ops.push(kvStorage.setItem(KEYS.user, JSON.stringify(user)));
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
      kvStorage.getItem(KEYS.accessToken),
      kvStorage.getItem(KEYS.refreshToken),
      kvStorage.getItem(KEYS.deviceId),
      kvStorage.getItem(KEYS.user),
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
      kvStorage.deleteItem(KEYS.accessToken),
      kvStorage.deleteItem(KEYS.refreshToken),
      kvStorage.deleteItem(KEYS.deviceId),
      kvStorage.deleteItem(KEYS.user),
      syncStorage.clearLastSyncSeq(),
    ]);
  } catch (error) {
    console.warn('[secureStorage] clearSession failed', error?.message);
  }
}

async function updateStoredUser(user) {
  try {
    if (!user) return;
    await kvStorage.setItem(KEYS.user, JSON.stringify(user));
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
