import { baseApi } from '../../store/api/baseApi';
import { setUser } from '../../store/slices/authSlice';
import syncStorage from '../storage/syncStorage';
import secureStorage from '../storage/secureStorage';

const CHAT_ACTIONS = new Set([
  'chat.pin',
  'chat.unpin',
  'chat.archive',
  'chat.unarchive',
  'chat.mute',
  'chat.unmute',
]);

const MESSAGE_ACTIONS = new Set(['message.star', 'message.unstar']);

function chatInvalidateTags(chatId) {
  const tags = [
    { type: 'Chats', id: 'LIST_active' },
    { type: 'Chats', id: 'LIST_archived' },
  ];
  if (chatId) {
    tags.push({ type: 'Chats', id: chatId });
  }
  return tags;
}

function messageInvalidateTags(chatId, messageId) {
  const tags = [{ type: 'Messages', id: 'STARRED' }];
  if (chatId) {
    tags.push({ type: 'Messages', id: chatId });
  }
  if (messageId) {
    tags.push({ type: 'Messages', id: messageId });
  }
  return tags;
}

export async function applySyncEvent(dispatch, event, getState) {
  if (!event?.action || typeof event.seq !== 'number') return false;

  try {
    if (CHAT_ACTIONS.has(event.action)) {
      const chatId = event.payload?.chatId || event.entityId;
      dispatch(baseApi.util.invalidateTags(chatInvalidateTags(chatId)));
      return true;
    }

    if (MESSAGE_ACTIONS.has(event.action)) {
      const chatId = event.payload?.chatId;
      const messageId = event.payload?.messageId || event.entityId;
      dispatch(baseApi.util.invalidateTags(messageInvalidateTags(chatId, messageId)));
      return true;
    }

    if (event.action === 'user.profile.patch') {
      dispatch(baseApi.util.invalidateTags(['User']));
      const current = getState?.()?.auth?.user;
      if (current && event.payload) {
        const nextUser = {
          ...current,
          ...event.payload,
        };
        dispatch(setUser(nextUser));
        await secureStorage.updateStoredUser(nextUser);
      }
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

export async function applySyncEvents(dispatch, events, getState) {
  if (!Array.isArray(events) || !events.length) return 0;

  let applied = 0;
  let maxSeq = await syncStorage.getLastSyncSeq();

  for (const event of events) {
    if (!event || typeof event.seq !== 'number') continue;
    if (event.seq <= maxSeq) continue;

    const ok = await applySyncEvent(dispatch, event, getState);
    if (ok || event.seq) {
      applied += 1;
      maxSeq = Math.max(maxSeq, event.seq);
    }
  }

  if (maxSeq > 0) {
    await syncStorage.setLastSyncSeq(maxSeq);
  }

  return applied;
}

export async function catchUpFromServer(dispatch, getState, fetchEvents) {
  let since = await syncStorage.getLastSyncSeq();
  let pages = 0;
  let totalApplied = 0;
  const maxPages = 20;

  while (pages < maxPages) {
    const result = await fetchEvents({ since, limit: 100 });
    const data = result?.data;
    if (!data?.events?.length) {
      if (typeof data?.latestSeq === 'number' && data.latestSeq > since) {
        await syncStorage.setLastSyncSeq(data.latestSeq);
      }
      break;
    }

    const applied = await applySyncEvents(dispatch, data.events, getState);
    totalApplied += applied;
    since = data.nextCursor ?? data.events[data.events.length - 1].seq;
    pages += 1;

    if (!data.hasMore) {
      if (typeof data.latestSeq === 'number') {
        const current = await syncStorage.getLastSyncSeq();
        if (data.latestSeq > current) {
          await syncStorage.setLastSyncSeq(data.latestSeq);
        }
      }
      break;
    }
  }

  return totalApplied;
}

export default {
  applySyncEvent,
  applySyncEvents,
  catchUpFromServer,
};
