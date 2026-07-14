import { useEffect, useMemo } from 'react';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  setUserOnline,
  setTyping,
  setRecording,
  hydratePresenceUsers,
  resetPresence,
} from '../store/slices/presenceSlice';
import {
  subscribePresenceUpdate,
  subscribeTypingStart,
  subscribeTypingStop,
  subscribeRecordingStart,
  subscribeRecordingStop,
} from '../services/socket/socketManager';
import { formatLastSeen } from '../utils/formatTime';

const TYPING_LOCAL_TTL_MS = 5500;

export function usePresenceBindings({ enabled = true } = {}) {
  const dispatch = useAppDispatch();
  const status = useAppSelector((s) => s.auth.status);

  useEffect(() => {
    if (!enabled || status !== 'authenticated') return undefined;

    const typingExpireTimers = new Map();

    const clearTypingExpire = (chatId, userId) => {
      const key = `${chatId}:${userId}`;
      const timer = typingExpireTimers.get(key);
      if (timer) {
        clearTimeout(timer);
        typingExpireTimers.delete(key);
      }
    };

    const unsubPresence = subscribePresenceUpdate((payload) => {
      if (!payload?.userId) return;
      dispatch(
        setUserOnline({
          userId: payload.userId,
          isOnline: Boolean(payload.isOnline),
          lastSeenAt: payload.lastSeenAt || null,
          lastSeenVisible: payload.lastSeenVisible !== false,
        }),
      );
    });

    const unsubTypingStart = subscribeTypingStart((payload) => {
      if (!payload?.chatId || !payload?.userId) return;
      dispatch(
        setTyping({
          chatId: payload.chatId,
          userId: payload.userId,
          isTyping: true,
        }),
      );
      const key = `${payload.chatId}:${payload.userId}`;
      clearTypingExpire(payload.chatId, payload.userId);
      typingExpireTimers.set(
        key,
        setTimeout(() => {
          dispatch(
            setTyping({
              chatId: payload.chatId,
              userId: payload.userId,
              isTyping: false,
            }),
          );
          typingExpireTimers.delete(key);
        }, TYPING_LOCAL_TTL_MS),
      );
    });

    const unsubTypingStop = subscribeTypingStop((payload) => {
      if (!payload?.chatId || !payload?.userId) return;
      clearTypingExpire(payload.chatId, payload.userId);
      dispatch(
        setTyping({
          chatId: payload.chatId,
          userId: payload.userId,
          isTyping: false,
        }),
      );
    });

    const unsubRecordingStart = subscribeRecordingStart((payload) => {
      if (!payload?.chatId || !payload?.userId) return;
      dispatch(
        setRecording({
          chatId: payload.chatId,
          userId: payload.userId,
          isRecording: true,
        }),
      );
    });

    const unsubRecordingStop = subscribeRecordingStop((payload) => {
      if (!payload?.chatId || !payload?.userId) return;
      dispatch(
        setRecording({
          chatId: payload.chatId,
          userId: payload.userId,
          isRecording: false,
        }),
      );
    });

    return () => {
      typingExpireTimers.forEach((timer) => clearTimeout(timer));
      typingExpireTimers.clear();
      unsubPresence();
      unsubTypingStart();
      unsubTypingStop();
      unsubRecordingStart();
      unsubRecordingStop();
    };
  }, [dispatch, enabled, status]);

  useEffect(() => {
    if (status !== 'authenticated') {
      dispatch(resetPresence());
    }
  }, [dispatch, status]);
}

export function usePresence(userId, fallback = null) {
  const entry = useAppSelector((s) =>
    userId ? s.presence.onlineUsers[String(userId)] : null,
  );

  return useMemo(() => {
    const isOnline =
      entry?.isOnline != null ? entry.isOnline : Boolean(fallback?.isOnline);
    const lastSeenVisible =
      entry?.lastSeenVisible != null
        ? entry.lastSeenVisible
        : fallback?.lastSeenVisible !== false;
    const lastSeenAt =
      entry?.lastSeenAt != null
        ? entry.lastSeenAt
        : fallback?.lastSeenAt || null;

    let subtitle = '';
    if (isOnline) subtitle = 'Online';
    else if (lastSeenVisible && lastSeenAt) subtitle = formatLastSeen(lastSeenAt);
    else subtitle = '';

    return {
      isOnline: Boolean(isOnline),
      lastSeenAt,
      lastSeenVisible,
      subtitle,
    };
  }, [entry, fallback]);
}

export function useChatTypingState(chatId, excludeUserId) {
  const typingMap = useAppSelector((s) =>
    chatId ? s.presence.typingByChatId[String(chatId)] : null,
  );
  const recordingMap = useAppSelector((s) =>
    chatId ? s.presence.recordingByChatId[String(chatId)] : null,
  );

  return useMemo(() => {
    const typingUserIds = Object.keys(typingMap || {}).filter(
      (id) => String(id) !== String(excludeUserId || ''),
    );
    const recordingUserIds = Object.keys(recordingMap || {}).filter(
      (id) => String(id) !== String(excludeUserId || ''),
    );

    return {
      isTyping: typingUserIds.length > 0,
      isRecording: recordingUserIds.length > 0,
      typingUserIds,
      recordingUserIds,
    };
  }, [typingMap, recordingMap, excludeUserId]);
}

export function hydrateFromChatPeers(dispatch, chats = []) {
  const peers = chats
    .map((chat) => chat?.peer)
    .filter(Boolean)
    .map((peer) => ({
      userId: peer.id,
      isOnline: peer.isOnline,
      lastSeenAt: peer.lastSeenAt,
      lastSeenVisible: peer.lastSeenVisible,
    }));
  if (peers.length) dispatch(hydratePresenceUsers(peers));
}

export default usePresence;
