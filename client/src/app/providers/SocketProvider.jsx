import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useAppSelector } from '../../store/hooks';
import {
  connectSocket,
  disconnectSocket,
  getSocket,
  isSocketConnected,
  subscribeConnect,
  subscribeDisconnect,
} from '../../services/socket/socketManager';
import { drainOutbox } from '../../services/messaging/outboxDrain';
import { usePresenceBindings } from '../../hooks/usePresence';
import { useGroupSocketBindings } from '../../hooks/useGroupSocketBindings';
import { useSyncBindings } from '../../hooks/useSyncBindings';
import { useE2eBootstrap } from '../../hooks/useE2eBootstrap';
import { usePushBootstrap } from '../../hooks/usePushBootstrap';

const SocketContext = createContext({
  socket: null,
  isConnected: false,
});

export function useSocketContext() {
  return useContext(SocketContext);
}

export default function SocketProvider({ children }) {
  const accessToken = useAppSelector((s) => s.auth.accessToken);
  const status = useAppSelector((s) => s.auth.status);
  const [isConnected, setIsConnected] = useState(false);

  usePresenceBindings({ enabled: status === 'authenticated' });
  useGroupSocketBindings({ enabled: status === 'authenticated' });
  useSyncBindings({ enabled: status === 'authenticated' });
  useE2eBootstrap({ enabled: status === 'authenticated' });
  usePushBootstrap({ enabled: status === 'authenticated' });

  useEffect(() => {
    if (status !== 'authenticated' || !accessToken) {
      disconnectSocket();
      setIsConnected(false);
      return undefined;
    }

    connectSocket(accessToken);
    setIsConnected(isSocketConnected());

    const unsubConnect = subscribeConnect(() => {
      setIsConnected(true);
      drainOutbox().catch(() => {});
    });
    const unsubDisconnect = subscribeDisconnect(() => setIsConnected(false));

    const appStateSub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && accessToken) {
        connectSocket(accessToken);
        if (isSocketConnected()) {
          drainOutbox().catch(() => {});
        }
      }
    });

    return () => {
      unsubConnect();
      unsubDisconnect();
      appStateSub.remove();
    };
  }, [accessToken, status]);

  useEffect(() => {
    if (status !== 'authenticated') {
      disconnectSocket();
    }
  }, [status]);

  const value = useMemo(
    () => ({
      socket: getSocket(),
      isConnected,
    }),
    [isConnected],
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}
