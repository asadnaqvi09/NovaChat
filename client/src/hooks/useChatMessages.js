import { useCallback, useEffect, useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { useAppSelector, useAppDispatch } from '../store/hooks';
import {
  useLazyListMessagesQuery,
  useSendMessageRestMutation,
} from '../store/api/messagesApi';
import { useSocket } from './useSocket';
import {
  joinChatRoom,
  leaveChatRoom,
  markDeliveredSocket,
  markSeenSocket,
  sendMessageSocket,
  subscribeMessageNew,
  subscribeMessageStatus,
  subscribeMessageDeleted,
  subscribeReactionUpdate,
  isSocketConnected,
} from '../services/socket/socketManager';
import {
  listMessagesForChat,
  replaceLocalWithServer,
  upsertMessage,
  updateMessageStatus,
} from '../services/storage/messageRepository';
import { enqueueOutbox, markOutboxSent, markOutboxFailed } from '../services/storage/outbox';
import { drainOutbox } from '../services/messaging/outboxDrain';
import { baseApi } from '../store/api/baseApi';
import {
  encryptTextForPeer,
  encryptTextForGroup,
  decryptIncomingMessage,
  maybeDecryptMessageList,
} from '../services/crypto/sessionCipher';
import { isE2eEnabled, isPlaintextDev } from '../services/crypto/e2eConfig';

function sortMessages(items) {
  return [...items].sort((a, b) => {
    const ta = new Date(a.createdAt).getTime();
    const tb = new Date(b.createdAt).getTime();
    if (ta !== tb) return ta - tb;
    return String(a.clientMessageId).localeCompare(String(b.clientMessageId));
  });
}

function mergeMessage(list, message) {
  const key = message.clientMessageId || message.id;
  const next = list.filter(
    (m) =>
      m.id !== message.id &&
      m.clientMessageId !== message.clientMessageId &&
      !(key && (m.id === key || m.clientMessageId === key)),
  );
  next.push(message);
  return sortMessages(next);
}

async function resolveDisplayMessage(localDeviceId, localUserId, message) {
  if (!message || !isE2eEnabled() || message.type !== 'text') {
    return message;
  }
  const result = await decryptIncomingMessage({
    localDeviceId,
    localUserId,
    message,
  });
  return {
    ...message,
    text: result.text,
    decryptFailed: Boolean(result.failed),
  };
}

export function useChatMessages(chatId, options = {}) {
  const peerUserId = options.peerUserId || null;
  const memberUserIds = options.memberUserIds || [];
  const dispatch = useAppDispatch();
  const userId = useAppSelector((s) => s.auth.user?.id);
  const deviceId = useAppSelector((s) => s.auth.deviceId);
  const accessToken = useAppSelector((s) => s.auth.accessToken);
  const { isConnected } = useSocket();
  const [messages, setMessages] = useState([]);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [error, setError] = useState(null);
  const [fetchMessages] = useLazyListMessagesQuery();
  const [sendMessageRest] = useSendMessageRestMutation();
  const chatIdRef = useRef(chatId);

  useEffect(() => {
    chatIdRef.current = chatId;
  }, [chatId]);

  const refreshFromLocal = useCallback(async () => {
    if (!chatId) return;
    const local = await listMessagesForChat(chatId);
    const decoded = await maybeDecryptMessageList(deviceId, local, userId);
    setMessages(sortMessages(decoded));
  }, [chatId, deviceId, userId]);

  const bootstrap = useCallback(async () => {
    if (!chatId) return;
    setIsBootstrapping(true);
    setError(null);
    try {
      // Show local cache immediately when available (no-op / fast on web memory store).
      try {
        await refreshFromLocal();
      } catch {
        /* local store optional */
      }

      const remote = await fetchMessages({ chatId, limit: 50 }).unwrap();
      const decodedList = [];
      for (const message of remote.messages || []) {
        const decoded = await resolveDisplayMessage(deviceId, userId, message);
        decodedList.push(decoded);
        try {
          await replaceLocalWithServer(decoded);
        } catch {
          /* persist best-effort */
        }
      }

      // Paint from network first so UI isn't blocked on local I/O.
      setMessages(sortMessages(decodedList));

      try {
        await refreshFromLocal();
      } catch {
        /* already showing remote */
      }
    } catch (err) {
      setError(err?.message || 'Failed to load messages');
      try {
        await refreshFromLocal();
      } catch {
        /* ignore */
      }
    } finally {
      setIsBootstrapping(false);
    }
  }, [chatId, fetchMessages, refreshFromLocal, deviceId, userId]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!chatId || !isConnected) return undefined;

    joinChatRoom(chatId).catch(() => {});
    drainOutbox().catch(() => {});

    return () => {
      leaveChatRoom(chatId).catch(() => {});
    };
  }, [chatId, isConnected]);

  useEffect(() => {
    if (!chatId || !userId) return undefined;

    const unsubNew = subscribeMessageNew(async (payload) => {
      const message = payload?.message;
      if (!message || message.chatId !== chatIdRef.current) return;

      const decoded = await resolveDisplayMessage(deviceId, userId, message);
      await replaceLocalWithServer(decoded);
      setMessages((prev) => mergeMessage(prev, decoded));

      if (String(message.senderId) !== String(userId) && !String(message.id).startsWith('local_')) {
        try {
          await markDeliveredSocket({
            chatId: message.chatId,
            messageIds: [message.id],
          });
        } catch {
          /* offline receipts retry later */
        }
      }

      dispatch(
        baseApi.util.invalidateTags([
          { type: 'Chats', id: 'LIST_active' },
          { type: 'Messages', id: message.chatId },
        ]),
      );
    });

    const unsubStatus = subscribeMessageStatus(async (payload) => {
      if (!payload?.messageId || payload.chatId !== chatIdRef.current) return;
      const nextStatus = payload.status || payload.state;
      await updateMessageStatus(payload.messageId, nextStatus);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === payload.messageId || m.clientMessageId === payload.messageId
            ? { ...m, status: nextStatus }
            : m,
        ),
      );
    });

    const unsubDeleted = subscribeMessageDeleted(async (payload) => {
      if (!payload || payload.chatId !== chatIdRef.current) return;
      if (payload.scope === 'everyone' && payload.message) {
        const decoded = await resolveDisplayMessage(deviceId, userId, payload.message);
        await replaceLocalWithServer(decoded);
        setMessages((prev) => mergeMessage(prev, decoded));
      } else if (payload.messageId) {
        setMessages((prev) => prev.filter((m) => m.id !== payload.messageId));
      }
    });

    const unsubReaction = subscribeReactionUpdate((payload) => {
      if (!payload?.messageId || payload.chatId !== chatIdRef.current) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === payload.messageId
            ? { ...m, reactions: payload.reactions || m.reactions }
            : m,
        ),
      );
    });

    return () => {
      unsubNew();
      unsubStatus();
      unsubDeleted();
      unsubReaction();
    };
  }, [chatId, userId, dispatch, deviceId]);

  useEffect(() => {
    if (!chatId || !userId || !messages.length || !isConnected) return;

    const lastIncoming = [...messages]
      .reverse()
      .find((m) => String(m.senderId) !== String(userId) && !String(m.id).startsWith('local_'));

    if (!lastIncoming) return;

    markSeenSocket({
      chatId,
      upToMessageId: lastIncoming.id,
    }).catch(() => {});
  }, [chatId, userId, messages, isConnected]);

  const sendTextMessage = useCallback(
    async (text, sendOptions = {}) => {
      const trimmed = String(text || '').trim();
      if (!trimmed || !chatId || !userId) return null;

      const replyToMessageId = sendOptions.replyToMessageId || null;
      const clientMessageId = uuidv4();
      const optimistic = {
        id: `local_${clientMessageId}`,
        chatId,
        senderId: userId,
        clientMessageId,
        type: 'text',
        text: trimmed,
        status: 'sending',
        replyToMessageId,
        replyTo: sendOptions.replyTo || null,
        reactions: [],
        isStarred: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        metadata: {},
      };

      await upsertMessage(optimistic);

      let payload = {
        chatId,
        clientMessageId,
        type: 'text',
        text: trimmed,
        replyToMessageId,
      };

      if (isE2eEnabled() && peerUserId && accessToken && deviceId) {
        try {
          const encrypted = await encryptTextForPeer({
            accessToken,
            localDeviceId: deviceId,
            localUserId: userId,
            peerUserId,
            plaintext: trimmed,
          });
          payload = {
            ...payload,
            text: encrypted.text || (isPlaintextDev() ? trimmed : ''),
            ciphertext: encrypted.ciphertext,
          };
        } catch (err) {
          if (!isPlaintextDev()) {
            throw err;
          }
        }
      } else if (isE2eEnabled() && !peerUserId && accessToken && deviceId) {
        try {
          const peers = (memberUserIds || [])
            .map(String)
            .filter((id) => id && id !== String(userId));
          const encrypted = await encryptTextForGroup({
            accessToken,
            localDeviceId: deviceId,
            localUserId: userId,
            chatId,
            peerUserIds: peers,
            plaintext: trimmed,
          });
          payload = {
            ...payload,
            text: encrypted.text || (isPlaintextDev() ? trimmed : ''),
            ciphertext: encrypted.ciphertext,
          };
        } catch (err) {
          if (!isPlaintextDev()) {
            throw err;
          }
        }
      }

      await enqueueOutbox({
        clientMessageId,
        chatId,
        payload,
      });
      setMessages((prev) => mergeMessage(prev, optimistic));

      try {
        let result = null;
        if (isSocketConnected()) {
          const response = await sendMessageSocket(payload);
          if (!response?.success) {
            throw new Error(response?.error?.message || 'Send failed');
          }
          result = response.data.message;
        } else {
          const rest = await sendMessageRest({ chatId, ...payload }).unwrap();
          result = rest.message;
        }

        const decoded = await resolveDisplayMessage(deviceId, userId, {
          ...result,
          text: trimmed,
        });
        await replaceLocalWithServer(decoded);
        await markOutboxSent(clientMessageId);
        setMessages((prev) => mergeMessage(prev, decoded));
        dispatch(
          baseApi.util.invalidateTags([
            { type: 'Chats', id: 'LIST_active' },
            { type: 'Messages', id: chatId },
          ]),
        );
        return decoded;
      } catch (err) {
        await markOutboxFailed(clientMessageId, err.message);
        await updateMessageStatus(clientMessageId, 'failed');
        setMessages((prev) =>
          prev.map((m) =>
            m.clientMessageId === clientMessageId ? { ...m, status: 'failed' } : m,
          ),
        );
        throw err;
      }
    },
    [
      chatId,
      userId,
      peerUserId,
      memberUserIds,
      accessToken,
      deviceId,
      sendMessageRest,
      dispatch,
    ],
  );

  const patchLocalMessage = useCallback((messageId, patch) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, ...patch } : m)),
    );
  }, []);

  const removeLocalMessage = useCallback((messageId) => {
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  }, []);

  const deliverMediaMessage = useCallback(
    async ({ type, metadata, replyToMessageId = null, replyTo = null, optimisticExtras = {} }) => {
      if (!chatId || !userId) return null;

      const clientMessageId = uuidv4();
      const preview =
        type === 'image' ? '📷 Photo' : type === 'voice' ? '🎤 Voice message' : 'Media';
      const optimistic = {
        id: `local_${clientMessageId}`,
        chatId,
        senderId: userId,
        clientMessageId,
        type,
        text: preview,
        status: 'sending',
        replyToMessageId,
        replyTo,
        reactions: [],
        isStarred: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        metadata: {
          ...metadata,
          ...optimisticExtras,
        },
      };

      await upsertMessage(optimistic);
      const payload = {
        chatId,
        clientMessageId,
        type,
        text: preview,
        metadata: {
          mediaAttachmentId: metadata.mediaAttachmentId,
        },
        replyToMessageId,
      };
      await enqueueOutbox({
        clientMessageId,
        chatId,
        payload,
      });
      setMessages((prev) => mergeMessage(prev, optimistic));

      try {
        let result = null;
        if (isSocketConnected()) {
          const response = await sendMessageSocket(payload);
          if (!response?.success) {
            throw new Error(response?.error?.message || 'Send failed');
          }
          result = response.data.message;
        } else {
          const rest = await sendMessageRest({ chatId, ...payload }).unwrap();
          result = rest.message;
        }

        await replaceLocalWithServer(result);
        await markOutboxSent(clientMessageId);
        setMessages((prev) => mergeMessage(prev, result));
        dispatch(
          baseApi.util.invalidateTags([
            { type: 'Chats', id: 'LIST_active' },
            { type: 'Messages', id: chatId },
          ]),
        );
        return result;
      } catch (err) {
        await markOutboxFailed(clientMessageId, err.message);
        await updateMessageStatus(clientMessageId, 'failed');
        setMessages((prev) =>
          prev.map((m) =>
            m.clientMessageId === clientMessageId ? { ...m, status: 'failed' } : m,
          ),
        );
        throw err;
      }
    },
    [chatId, userId, sendMessageRest, dispatch],
  );

  return {
    messages,
    setMessages,
    isBootstrapping,
    error,
    refetch: bootstrap,
    sendTextMessage,
    deliverMediaMessage,
    patchLocalMessage,
    removeLocalMessage,
    isConnected,
  };
}

export default useChatMessages;
