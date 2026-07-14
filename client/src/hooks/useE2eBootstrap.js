import { useEffect, useRef } from 'react';
import { useAppSelector } from '../store/hooks';
import { ensureKeysRegistered } from '../services/crypto/sessionCipher';
import { isE2eEnabled } from '../services/crypto/e2eConfig';

export function useE2eBootstrap({ enabled = true } = {}) {
  const accessToken = useAppSelector((s) => s.auth.accessToken);
  const deviceId = useAppSelector((s) => s.auth.deviceId);
  const status = useAppSelector((s) => s.auth.status);
  const ranFor = useRef(null);

  useEffect(() => {
    if (!enabled || !isE2eEnabled()) return undefined;
    if (status !== 'authenticated' || !accessToken || !deviceId) return undefined;

    const key = `${deviceId}:${accessToken.slice(0, 12)}`;
    if (ranFor.current === key) return undefined;
    ranFor.current = key;

    ensureKeysRegistered({ accessToken, deviceId }).catch(() => {});
    return undefined;
  }, [enabled, accessToken, deviceId, status]);
}

export default useE2eBootstrap;
