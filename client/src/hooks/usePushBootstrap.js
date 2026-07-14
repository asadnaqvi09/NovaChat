import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useAppSelector } from '../store/hooks';
import { registerPushTokenWithServer } from '../services/push/pushRegistration';
import {
  bindNotificationListeners,
  handleInitialNotificationResponse,
} from '../services/push/notificationHandler';

function resolvePlatform() {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'unknown';
}

export function usePushBootstrap({ enabled = true } = {}) {
  const accessToken = useAppSelector((s) => s.auth.accessToken);
  const status = useAppSelector((s) => s.auth.status);
  const lastTokenRef = useRef(null);
  const registeredForRef = useRef(null);

  useEffect(() => {
    const unbind = bindNotificationListeners();
    handleInitialNotificationResponse().catch(() => {});
    return unbind;
  }, []);

  useEffect(() => {
    if (!enabled || status !== 'authenticated' || !accessToken) {
      registeredForRef.current = null;
      lastTokenRef.current = null;
      return undefined;
    }

    let cancelled = false;

    async function register(force = false) {
      const sessionKey = accessToken.slice(0, 24);
      if (!force && registeredForRef.current === sessionKey) return;

      const result = await registerPushTokenWithServer({
        accessToken,
        platform: resolvePlatform(),
      });

      if (cancelled) return;

      if (result.registered) {
        registeredForRef.current = sessionKey;
        lastTokenRef.current = result.pushToken || null;
      }
    }

    register(false).catch(() => {});

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        register(true).catch(() => {});
      }
    });

    return () => {
      cancelled = true;
      appStateSub.remove();
    };
  }, [accessToken, enabled, status]);
}

export default usePushBootstrap;
