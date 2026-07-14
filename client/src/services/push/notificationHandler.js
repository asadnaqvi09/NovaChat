import * as Notifications from 'expo-notifications';
import { navigationRef } from '../../app/navigation/navigationRef';

function extractRoute(data = {}) {
  if (data.chatId) {
    return { name: 'Chat', params: { chatId: String(data.chatId) } };
  }
  if (data.callId) {
    return {
      name: 'CallStack',
      params: {
        screen: 'IncomingCall',
        params: { callId: String(data.callId) },
      },
    };
  }
  if (data.userId && (data.type === 'status' || data.deepLink?.includes('/status/'))) {
    return { name: 'StatusViewer', params: { userId: String(data.userId) } };
  }

  const deepLink = data.deepLink ? String(data.deepLink) : '';
  const chatMatch = deepLink.match(/novachat:\/\/chat\/([^/?#]+)/i);
  if (chatMatch?.[1]) {
    return { name: 'Chat', params: { chatId: chatMatch[1] } };
  }
  const callMatch = deepLink.match(/novachat:\/\/call\/([^/?#]+)/i);
  if (callMatch?.[1]) {
    return {
      name: 'CallStack',
      params: {
        screen: 'IncomingCall',
        params: { callId: callMatch[1] },
      },
    };
  }
  const statusMatch = deepLink.match(/novachat:\/\/status\/([^/?#]+)/i);
  if (statusMatch?.[1]) {
    return { name: 'StatusViewer', params: { userId: statusMatch[1] } };
  }

  return null;
}

function whenNavigationReady(callback, attempts = 50) {
  if (navigationRef.isReady()) {
    callback();
    return;
  }
  if (attempts <= 0) return;
  setTimeout(() => whenNavigationReady(callback, attempts - 1), 100);
}

export function navigateFromNotificationData(data = {}) {
  const route = extractRoute(data);
  if (!route) return;

  whenNavigationReady(() => {
    try {
      navigationRef.navigate(route.name, route.params);
    } catch {
      /* ignore */
    }
  });
}

export function bindNotificationListeners() {
  const receivedSub = Notifications.addNotificationReceivedListener(() => {});

  const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response?.notification?.request?.content?.data || {};
    navigateFromNotificationData(data);
  });

  return () => {
    receivedSub.remove();
    responseSub.remove();
  };
}

export async function handleInitialNotificationResponse() {
  try {
    const response = await Notifications.getLastNotificationResponseAsync();
    if (!response) return;
    const data = response?.notification?.request?.content?.data || {};
    navigateFromNotificationData(data);
  } catch {
    /* ignore */
  }
}

export default {
  bindNotificationListeners,
  handleInitialNotificationResponse,
  navigateFromNotificationData,
};
