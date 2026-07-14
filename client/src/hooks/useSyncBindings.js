import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { store } from '../store';
import { useLazyGetSyncEventsQuery } from '../store/api/syncApi';
import {
  subscribeConnect,
  subscribeSyncDelta,
} from '../services/socket/socketManager';
import {
  applySyncEvent,
  catchUpFromServer,
} from '../services/sync/applySyncEvents';
import syncStorage from '../services/storage/syncStorage';

export function useSyncBindings({ enabled = true } = {}) {
  const dispatch = useAppDispatch();
  const status = useAppSelector((s) => s.auth.status);
  const [fetchSyncEvents] = useLazyGetSyncEventsQuery();
  const catchUpInFlight = useRef(false);

  useEffect(() => {
    if (!enabled || status !== 'authenticated') return undefined;

    async function runCatchUp() {
      if (catchUpInFlight.current) return;
      catchUpInFlight.current = true;
      try {
        await catchUpFromServer(dispatch, store.getState, async ({ since, limit }) => {
          const result = await fetchSyncEvents({ since, limit });
          if (result.error) {
            return { data: { events: [], latestSeq: since, hasMore: false } };
          }
          return { data: result.data };
        });
      } catch {
        /* quiet — retry on next connect / foreground */
      } finally {
        catchUpInFlight.current = false;
      }
    }

    runCatchUp();

    const unsubConnect = subscribeConnect(() => {
      runCatchUp();
    });

    const unsubDelta = subscribeSyncDelta(async (event) => {
      if (!event || typeof event.seq !== 'number') return;
      try {
        const last = await syncStorage.getLastSyncSeq();
        if (event.seq <= last) return;
        if (event.seq > last + 1) {
          await runCatchUp();
          return;
        }
        await applySyncEvent(dispatch, event, store.getState);
        await syncStorage.setLastSyncSeq(event.seq);
      } catch {
        /* quiet */
      }
    });

    const appStateSub = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        runCatchUp();
      }
    });

    return () => {
      unsubConnect();
      unsubDelta();
      appStateSub.remove();
    };
  }, [dispatch, enabled, fetchSyncEvents, status]);
}

export default useSyncBindings;
