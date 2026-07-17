import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { ArrowLeft, MoreVertical, MessageSquare, Star, Phone, Video } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGetChatQuery, useListChatsQuery } from '../../store/api/chatsApi';
import {
  useAddReactionMutation,
  useRemoveReactionMutation,
  useStarMessageMutation,
  useUnstarMessageMutation,
  useForwardMessageMutation,
  useDeleteMessageMutation,
} from '../../store/api/messagesApi';
import {
  useCreateMediaUploadUrlMutation,
  useConfirmMediaMutation,
} from '../../store/api/mediaApi';
import { useCreateCallMutation } from '../../store/api/callsApi';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { setActiveCall, setCallStatus } from '../../store/slices/callSlice';
import { joinCallRoom } from '../../services/socket/callsSocket';
import { useTheme } from '../../app/providers/ThemeProvider';
import { useChatMessages } from '../../hooks/useChatMessages';
import { usePresence, useChatTypingState } from '../../hooks/usePresence';
import { useTyping } from '../../hooks/useTyping';
import { pickChatImage } from '../../utils/permissions';
import { compressChatImage } from '../../services/media/imageCompressor';
import { uploadToCloudinary } from '../../services/media/mediaUploader';
import { useResponsiveLayout } from '../../utils/responsive';
import {
  saveErrorToast,
  saveMediaToDevice,
} from '../../services/media/mediaSave';
import {
  startVoiceRecording,
  stopVoiceRecording,
  getMaxVoiceDurationMs,
} from '../../services/media/voiceRecorder';
import {
  emitRecordingStart,
  emitRecordingStop,
  subscribeGroupMemberRemoved,
} from '../../services/socket/socketManager';
import { useGetGroupQuery } from '../../store/api/groupsApi';
import Avatar from '../../components/ui/Avatar';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';
import MessageBubble from '../../components/chat/MessageBubble';
import ComposerBar from '../../components/chat/ComposerBar';
import ReactionBar from '../../components/chat/ReactionBar';
import TypingDots from '../../components/chat/TypingDots';
import VoiceRecordingOverlay from '../../components/chat/VoiceRecordingOverlay';

export default function ChatScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { colors: theme } = useTheme();
  const { iconBtn, isNarrow } = useResponsiveLayout();
  const myUserId = useAppSelector((s) => s.auth.user?.id);
  const listRef = useRef(null);

  const chatId = route.params?.chatId;
  const fallbackTitle = route.params?.title;
  const fallbackPeer = route.params?.peer;

  const { data, isLoading, isError, refetch } = useGetChatQuery(chatId, {
    skip: !chatId,
  });
  const { data: chatsData } = useListChatsQuery({ filter: 'active' });

  const chat = data?.chat;
  const title = chat?.title || fallbackTitle || 'Chat';
  const peer = chat?.peer || fallbackPeer;
  const peerId = peer?.id;
  const isGroup = chat?.type === 'group';
  const groupSettings = chat?.group;
  const myRole = chat?.myRole || chat?.membership?.role;
  const isGroupAdmin = myRole === 'admin';
  const adminsOnlyMessaging = Boolean(groupSettings?.adminsOnlyMessaging);
  const cannotSend =
    !chatId || (isGroup && adminsOnlyMessaging && !isGroupAdmin);

  const { data: groupData } = useGetGroupQuery(chatId, {
    skip: !chatId || !isGroup,
  });
  const groupMemberCount = groupData?.memberCount;
  const memberUserIds = useMemo(() => {
    if (!isGroup) return [];
    return (groupData?.members || [])
      .map((m) => m.userId || m.user?.id)
      .filter(Boolean)
      .map(String);
  }, [groupData?.members, isGroup]);

  const {
    messages,
    isBootstrapping,
    error: messagesError,
    refetch: refetchMessages,
    sendTextMessage,
    deliverMediaMessage,
    patchLocalMessage,
    removeLocalMessage,
    setMessages,
    isConnected,
  } = useChatMessages(chatId, {
    peerUserId: isGroup ? null : peerId || null,
    memberUserIds,
  });

  const [addReaction] = useAddReactionMutation();
  const [removeReaction] = useRemoveReactionMutation();
  const [starMessage] = useStarMessageMutation();
  const [unstarMessage] = useUnstarMessageMutation();
  const [forwardMessage] = useForwardMessageMutation();
  const [deleteMessage] = useDeleteMessageMutation();
  const [createMediaUploadUrl] = useCreateMediaUploadUrlMutation();
  const [confirmMedia] = useConfirmMediaMutation();
  const [createCall] = useCreateCallMutation();
  const dispatch = useAppDispatch();

  const [replyTo, setReplyTo] = useState(null);
  const [actionMessage, setActionMessage] = useState(null);
  const [forwardOpen, setForwardOpen] = useState(false);
  const [selectedForwardIds, setSelectedForwardIds] = useState([]);
  const [recording, setRecording] = useState(false);
  const [recordingMs, setRecordingMs] = useState(0);
  const [recordingWave, setRecordingWave] = useState([]);
  const recordingTimerRef = useRef(null);
  const mediaBusyRef = useRef(false);
  const sendRecordingRef = useRef(null);

  const presence = usePresence(isGroup ? null : peerId, peer);
  const { isTyping, isRecording } = useChatTypingState(chatId, myUserId);
  const { startTyping, stopTyping } = useTyping(chatId);

  async function startCall(type) {
    if (!chatId) return;
    try {
      const result = await createCall({ chatId, type }).unwrap();
      const call = result?.call;
      if (!call?.id) return;
      dispatch(setActiveCall(call));
      dispatch(setCallStatus('ringing'));
      await joinCallRoom(call.id).catch(() => {});
      if (call.scope === 'group') {
        navigation.navigate('CallStack', {
          screen: 'OutgoingCall',
          params: { callId: call.id, call },
        });
      } else {
        navigation.navigate('CallStack', {
          screen: 'OutgoingCall',
          params: {
            callId: call.id,
            call,
            peerName: title,
          },
        });
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: error?.data?.message || error?.message || 'Could not start call',
      });
    }
  }

  useEffect(() => {
    if (!chatId || !myUserId || !isGroup) return undefined;
    return subscribeGroupMemberRemoved((payload) => {
      if (
        String(payload?.chatId) === String(chatId) &&
        String(payload?.userId) === String(myUserId)
      ) {
        Toast.show({
          type: 'info',
          text1: payload.reason === 'kick' ? 'Removed from group' : 'You left the group',
        });
        navigation.navigate('HomeTabs');
      }
    });
  }, [chatId, myUserId, isGroup, navigation]);

  let subtitle = 'Connecting…';
  if (isConnected) {
    if (isRecording) subtitle = 'recording…';
    else if (isTyping) subtitle = 'typing…';
    else if (isGroup) {
      if (groupMemberCount) {
        subtitle = `${groupMemberCount} members · tap for info`;
      } else {
        subtitle = 'tap for info';
      }
    } else if (presence.isOnline) subtitle = 'Online';
    else if (presence.subtitle) subtitle = presence.subtitle;
    else subtitle = '';
  }

  const forwardTargets = useMemo(
    () => (chatsData?.chats || []).filter((c) => c.id !== chatId).slice(0, 20),
    [chatsData?.chats, chatId],
  );

  async function handleSend(text, options = {}) {
    try {
      await sendTextMessage(text, {
        replyToMessageId: options.replyToMessageId || replyTo?.id || null,
        replyTo: replyTo
          ? {
              id: replyTo.id,
              senderName: replyTo.senderName || (String(replyTo.senderId) === String(myUserId) ? 'You' : title),
              text: replyTo.text,
              type: replyTo.type,
            }
          : null,
      });
      setReplyTo(null);
      requestAnimationFrame(() => {
        listRef.current?.scrollToEnd?.({ animated: true });
      });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Message not sent',
        text2: error?.message || 'Will retry when you are online.',
      });
    }
  }

  async function handleAttachImage() {
    if (!chatId || mediaBusyRef.current) return;
    const uploadClientId = `local_img_${Date.now()}`;
    try {
      mediaBusyRef.current = true;
      const picked = await pickChatImage();
      if (!picked) return;

      const compressed = await compressChatImage(picked.uri);
      const pending = {
        id: uploadClientId,
        chatId,
        senderId: myUserId,
        clientMessageId: uploadClientId,
        type: 'image',
        text: '📷 Photo',
        status: 'sending',
        replyToMessageId: replyTo?.id || null,
        replyTo: replyTo
          ? {
              id: replyTo.id,
              senderName:
                String(replyTo.senderId) === String(myUserId) ? 'You' : title,
              text: replyTo.text,
              type: replyTo.type,
            }
          : null,
        reactions: [],
        isStarred: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        metadata: {
          localUri: compressed.uri,
          uploadProgress: 0.05,
        },
      };
      setMessages((prev) => [...prev.filter((m) => m.id !== uploadClientId), pending]);

      const uploadRes = await createMediaUploadUrl({
        type: 'image',
        chatId,
      }).unwrap();

      const cloud = await uploadToCloudinary(compressed, uploadRes.upload, {
        onProgress: (value) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === uploadClientId
                ? {
                    ...m,
                    metadata: {
                      ...m.metadata,
                      uploadProgress: value,
                    },
                  }
                : m,
            ),
          );
        },
      });

      const confirmed = await confirmMedia({
        type: 'image',
        chatId,
        publicId: cloud.publicId,
        secureUrl: cloud.secureUrl,
        mimeType: compressed.mimeType,
        bytes: cloud.bytes,
        width: cloud.width || compressed.width,
        height: cloud.height || compressed.height,
      }).unwrap();

      setMessages((prev) => prev.filter((m) => m.id !== uploadClientId));

      await deliverMediaMessage({
        type: 'image',
        metadata: {
          mediaAttachmentId: confirmed.media.id,
          secureUrl: confirmed.media.secureUrl,
          publicId: confirmed.media.publicId,
          width: confirmed.media.width,
          height: confirmed.media.height,
        },
        replyToMessageId: replyTo?.id || null,
        replyTo: pending.replyTo,
        optimisticExtras: {
          localUri: compressed.uri,
          uploadProgress: 1,
        },
      });
      setReplyTo(null);
      requestAnimationFrame(() => {
        listRef.current?.scrollToEnd?.({ animated: true });
      });
    } catch (error) {
      setMessages((prev) => prev.filter((m) => m.id !== uploadClientId));
      Toast.show({
        type: 'error',
        text1: 'Photo not sent',
        text2: error?.message || error?.data?.message || 'Try again.',
      });
    } finally {
      mediaBusyRef.current = false;
    }
  }
  function clearRecordingTimer() {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  }

  async function handleStartRecording() {
    if (!chatId || recording || mediaBusyRef.current) return;
    try {
      stopTyping();
      await startVoiceRecording();
      setRecording(true);
      setRecordingMs(0);
      setRecordingWave([]);
      emitRecordingStart(chatId);
      const startedAt = Date.now();
      clearRecordingTimer();
      recordingTimerRef.current = setInterval(() => {
        const elapsed = Date.now() - startedAt;
        setRecordingMs(elapsed);
        setRecordingWave((prev) => {
          const next = [...prev, 0.2 + Math.random() * 0.6];
          return next.slice(-40);
        });
        if (elapsed >= getMaxVoiceDurationMs()) {
          sendRecordingRef.current?.();
        }
      }, 120);
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Cannot record',
        text2: error?.message || 'Microphone permission required.',
      });
    }
  }

  async function handleCancelRecording() {
    clearRecordingTimer();
    setRecording(false);
    setRecordingMs(0);
    setRecordingWave([]);
    emitRecordingStop(chatId);
    try {
      await stopVoiceRecording({ canceled: true });
    } catch {
      /* ignore */
    }
  }

  async function handleSendRecording() {
    if (!chatId) return;
    clearRecordingTimer();
    setRecording(false);
    emitRecordingStop(chatId);
    try {
      mediaBusyRef.current = true;
      const voice = await stopVoiceRecording({ canceled: false });
      if (!voice) return;

      const uploadRes = await createMediaUploadUrl({
        type: 'voice',
        chatId,
      }).unwrap();
      const cloud = await uploadToCloudinary(voice, uploadRes.upload);
      const confirmed = await confirmMedia({
        type: 'voice',
        chatId,
        publicId: cloud.publicId,
        secureUrl: cloud.secureUrl,
        mimeType: voice.mimeType,
        bytes: cloud.bytes,
        durationMs: voice.durationMs,
        waveform: voice.waveform,
      }).unwrap();

      await deliverMediaMessage({
        type: 'voice',
        metadata: {
          mediaAttachmentId: confirmed.media.id,
          secureUrl: confirmed.media.secureUrl,
          publicId: confirmed.media.publicId,
          durationMs: confirmed.media.durationMs,
          waveform: confirmed.media.waveform,
        },
        replyToMessageId: replyTo?.id || null,
        replyTo: replyTo
          ? {
              id: replyTo.id,
              senderName:
                String(replyTo.senderId) === String(myUserId) ? 'You' : title,
              text: replyTo.text,
              type: replyTo.type,
            }
          : null,
        optimisticExtras: {
          localUri: voice.uri,
          durationMs: voice.durationMs,
          waveform: voice.waveform,
        },
      });
      setReplyTo(null);
      requestAnimationFrame(() => {
        listRef.current?.scrollToEnd?.({ animated: true });
      });
    } catch (error) {
      if (error?.code === 'VOICE_TOO_SHORT') {
        Toast.show({ type: 'info', text1: 'Hold a bit longer', text2: 'Voice note was too short.' });
      } else {
        Toast.show({
          type: 'error',
          text1: 'Voice note not sent',
          text2: error?.message || 'Try again.',
        });
      }
    } finally {
      setRecordingMs(0);
      setRecordingWave([]);
      mediaBusyRef.current = false;
    }
  }

  sendRecordingRef.current = handleSendRecording;

  useEffect(
    () => () => {
      clearRecordingTimer();
      stopVoiceRecording({ canceled: true }).catch(() => {});
    },
    [],
  );
  async function handleToggleReaction(message, emoji) {
    if (!message?.id || String(message.id).startsWith('local_')) return;
    const existing = (message.reactions || []).find((r) => r.emoji === emoji && r.reactedByMe);
    try {
      if (existing) {
        const result = await removeReaction(message.id).unwrap();
        patchLocalMessage(message.id, result.message);
      } else {
        const result = await addReaction({ messageId: message.id, emoji }).unwrap();
        patchLocalMessage(message.id, result.message);
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Reaction failed',
        text2: error?.message || 'Try again.',
      });
    }
  }

  function openMessageActions(message) {
    if (!message || message.deletedForEveryone) return;
    setActionMessage(message);
  }

  function closeActions() {
    setActionMessage(null);
  }

  async function handleStarToggle() {
    const message = actionMessage;
    closeActions();
    if (!message) return;
    try {
      const result = message.isStarred
        ? await unstarMessage(message.id).unwrap()
        : await starMessage(message.id).unwrap();
      patchLocalMessage(message.id, result.message);
      Toast.show({
        type: 'success',
        text1: message.isStarred ? 'Removed from starred' : 'Starred',
      });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not update star',
        text2: error?.message || 'Try again.',
      });
    }
  }

  function handleReply() {
    const message = actionMessage;
    closeActions();
    if (!message) return;
    setReplyTo({
      ...message,
      senderName:
        String(message.senderId) === String(myUserId) ? 'You' : title,
    });
  }

  async function handleSaveMedia() {
    const message = actionMessage;
    closeActions();
    if (!message || (message.type !== 'image' && message.type !== 'voice')) {
      return;
    }

    const uri = message?.metadata?.secureUrl || message?.metadata?.localUri;
    if (!uri) {
      Toast.show({
        type: 'error',
        text1: 'Nothing to save',
        text2: 'This message has no downloadable media.',
      });
      return;
    }

    const mediaKind = message.type === 'voice' ? 'audio' : 'photo';
    try {
      await saveMediaToDevice({ uri, mediaKind });
      Toast.show({
        type: 'success',
        text1: mediaKind === 'audio' ? 'Voice note saved' : 'Photo saved',
        text2: 'Saved to your device library.',
      });
    } catch (error) {
      Toast.show(saveErrorToast(error, mediaKind));
    }
  }

  function handleForwardOpen() {
    setSelectedForwardIds([]);
    setForwardOpen(true);
    setActionMessage((current) => current);
  }

  async function handleForwardConfirm() {
    const message = actionMessage;
    if (!message || selectedForwardIds.length === 0) return;
    try {
      await forwardMessage({
        messageId: message.id,
        toChatIds: selectedForwardIds.slice(0, 5),
      }).unwrap();
      Toast.show({ type: 'success', text1: 'Message forwarded' });
      setForwardOpen(false);
      closeActions();
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Forward failed',
        text2: error?.message || 'Try again.',
      });
    }
  }

  function handleDelete() {
    const message = actionMessage;
    closeActions();
    if (!message) return;

    const buttons = [
      {
        text: 'Delete for me',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteMessage({ messageId: message.id, scope: 'me' }).unwrap();
            removeLocalMessage(message.id);
          } catch (error) {
            Toast.show({
              type: 'error',
              text1: 'Delete failed',
              text2: error?.message || 'Try again.',
            });
          }
        },
      },
    ];

    if (String(message.senderId) === String(myUserId)) {
      buttons.unshift({
        text: 'Delete for everyone',
        style: 'destructive',
        onPress: async () => {
          try {
            const result = await deleteMessage({
              messageId: message.id,
              scope: 'everyone',
            }).unwrap();
            if (result.message) patchLocalMessage(message.id, result.message);
          } catch (error) {
            Toast.show({
              type: 'error',
              text1: 'Delete failed',
              text2: error?.message || 'Try again.',
            });
          }
        },
      });
    }

    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Delete message?', undefined, buttons);
  }

  let body = null;
  if (isError) {
    body = (
      <ErrorState
        title="Couldn't open chat"
        subtitle="Check your connection and try again."
        onRetry={refetch}
      />
    );
  } else if ((isLoading && !chat) || (isBootstrapping && messages.length === 0)) {
    body = (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator size="large" color="#22C55E" />
      </View>
    );
  } else if (messagesError && messages.length === 0) {
    body = (
      <ErrorState
        title="Couldn't load messages"
        subtitle={messagesError}
        onRetry={refetchMessages}
      />
    );
  } else if (messages.length === 0) {
    body = (
      <EmptyState
        title="Say hello"
        subtitle="Send the first message to start the conversation."
        icon={<MessageSquare size={36} color="#16A34A" strokeWidth={2} />}
      />
    );
  } else {
    body = (
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id || item.clientMessageId}
        contentContainerClassName="px-3 pt-3"
        contentContainerStyle={{ paddingBottom: 12 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd?.({ animated: false })}
        renderItem={({ item }) => (
          <MessageBubble
            message={item}
            mine={String(item.senderId) === String(myUserId)}
            myUserId={myUserId}
            onLongPress={item.type === 'system' ? undefined : openMessageActions}
            onToggleReaction={(emoji) => handleToggleReaction(item, emoji)}
            onPressMedia={(message) => {
              const uri = message?.metadata?.secureUrl || message?.metadata?.localUri;
              if (!uri) return;
              navigation.navigate('MediaViewer', {
                uri,
                title: title || 'Photo',
                mediaKind: 'photo',
              });
            }}
          />
        )}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-light-bg dark:bg-dark-bg"
      style={{ paddingTop: insets.top }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View className="h-[56px] flex-row items-center border-b border-black/5 px-1 dark:border-white/5">
        <Pressable
          accessibilityLabel="Back"
          onPress={() => {
            if (navigation.canGoBack()) {
              navigation.goBack();
            } else {
              navigation.navigate('HomeTabs');
            }
          }}
          className="items-center justify-center"
          style={{ width: iconBtn, height: iconBtn }}
        >
          <ArrowLeft size={isNarrow ? 20 : 22} color={theme.text} strokeWidth={2} />
        </Pressable>

        <Avatar
          name={title}
          color={chat?.avatarColor || peer?.avatarColor || '#16A34A'}
          uri={chat?.avatarUrl || peer?.avatarUrl}
          size={isNarrow ? 32 : 36}
          online={!isGroup && presence.isOnline}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isGroup ? 'Group info' : 'Chat info'}
          disabled={!isGroup}
          onPress={() => {
            if (isGroup && chatId) {
              navigation.navigate('GroupInfo', { chatId });
            }
          }}
          className="min-w-0 flex-1 px-1.5"
        >
          <Text
            numberOfLines={1}
            className="font-semibold tracking-tight text-light-text dark:text-dark-text"
            style={{ fontSize: isNarrow ? 15 : 17 }}
          >
            {title}
          </Text>
          {isTyping && !isRecording ? (
            <View className="mt-0.5 flex-row items-center gap-1.5">
              <Text className="text-[12px] text-nova-green">typing</Text>
              <TypingDots color="#22C55E" />
            </View>
          ) : subtitle ? (
            <Text
              numberOfLines={1}
              className={`text-[12px] ${
                (!isGroup && presence.isOnline) || isRecording
                  ? 'text-nova-green'
                  : 'text-light-text-2 dark:text-dark-text-2'
              }`}
            >
              {subtitle}
            </Text>
          ) : null}
        </Pressable>

        <Pressable
          accessibilityLabel="Voice call"
          onPress={() => startCall('voice')}
          className="items-center justify-center"
          style={{ width: iconBtn, height: iconBtn }}
        >
          <Phone size={isNarrow ? 18 : 20} color={theme.text} strokeWidth={2} />
        </Pressable>
        <Pressable
          accessibilityLabel="Video call"
          onPress={() => startCall('video')}
          className="items-center justify-center"
          style={{ width: iconBtn, height: iconBtn }}
        >
          <Video size={isNarrow ? 18 : 20} color={theme.text} strokeWidth={2} />
        </Pressable>
        {!isNarrow ? (
          <Pressable
            accessibilityLabel="Starred messages"
            onPress={() => navigation.navigate('StarredMessages')}
            className="items-center justify-center"
            style={{ width: iconBtn, height: iconBtn }}
          >
            <Star size={20} color="#22C55E" strokeWidth={2} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityLabel={isGroup ? 'Group info' : 'Chat options'}
          onPress={() => {
            if (isGroup && chatId) {
              navigation.navigate('GroupInfo', { chatId });
            } else if (isNarrow) {
              navigation.navigate('StarredMessages');
            }
          }}
          disabled={!isGroup && !isNarrow}
          className={`items-center justify-center ${isGroup || isNarrow ? '' : 'opacity-40'}`}
          style={{ width: iconBtn, height: iconBtn }}
        >
          <MoreVertical size={isNarrow ? 18 : 20} color={theme.text} strokeWidth={2} />
        </Pressable>
      </View>

      <View className="flex-1">{body}</View>

      {cannotSend && isGroup ? (
        <View className="border-t border-black/5 bg-light-surface px-4 py-3 dark:border-white/5 dark:bg-dark-surface">
          <Text className="text-center text-[13px] text-light-text-2 dark:text-dark-text-2">
            Only admins can send messages
          </Text>
        </View>
      ) : (
        <ComposerBar
          onSend={handleSend}
          disabled={!chatId || cannotSend}
          replyTo={replyTo}
          onClearReply={() => setReplyTo(null)}
          onTypingChange={(active) => {
            if (active) startTyping();
            else stopTyping();
          }}
          onPressAttach={cannotSend ? undefined : handleAttachImage}
          onPressMic={cannotSend ? undefined : handleStartRecording}
          recordingActive={recording}
        />
      )}

      <VoiceRecordingOverlay
        visible={recording}
        durationMs={recordingMs}
        waveform={recordingWave}
        onCancel={handleCancelRecording}
        onSend={handleSendRecording}
      />

      <Modal
        visible={Boolean(actionMessage) && !forwardOpen}
        transparent
        animationType="fade"
        onRequestClose={closeActions}
      >
        <Pressable className="flex-1 justify-end bg-black/40" onPress={closeActions}>
          <Pressable
            className="rounded-t-3xl bg-light-bg px-4 pb-8 pt-3 dark:bg-dark-bg"
            onPress={(e) => e.stopPropagation()}
            style={{ paddingBottom: Math.max(insets.bottom, 24) }}
          >
            <View className="mb-3 items-center">
              <View className="h-1 w-10 rounded-full bg-black/15 dark:bg-white/15" />
            </View>
            <ReactionBar
              onSelectEmoji={async (emoji) => {
                const message = actionMessage;
                closeActions();
                if (message) await handleToggleReaction(message, emoji);
              }}
            />
            <Pressable onPress={handleReply} className="h-12 justify-center">
              <Text className="text-[16px] font-medium text-light-text dark:text-dark-text">
                Reply
              </Text>
            </Pressable>
            <Pressable onPress={handleStarToggle} className="h-12 justify-center">
              <Text className="text-[16px] font-medium text-light-text dark:text-dark-text">
                {actionMessage?.isStarred ? 'Unstar' : 'Star'}
              </Text>
            </Pressable>
            {actionMessage?.type === 'image' || actionMessage?.type === 'voice' ? (
              <Pressable onPress={handleSaveMedia} className="h-12 justify-center">
                <Text className="text-[16px] font-medium text-light-text dark:text-dark-text">
                  Save
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => {
                handleForwardOpen();
              }}
              className="h-12 justify-center"
            >
              <Text className="text-[16px] font-medium text-light-text dark:text-dark-text">
                Forward
              </Text>
            </Pressable>
            <Pressable onPress={handleDelete} className="h-12 justify-center">
              <Text className="text-[16px] font-medium text-nova-red">Delete</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={forwardOpen}
        animationType="slide"
        onRequestClose={() => setForwardOpen(false)}
      >
        <View className="flex-1 bg-light-bg dark:bg-dark-bg" style={{ paddingTop: insets.top }}>
          <View className="h-[60px] flex-row items-center justify-between px-4">
            <Pressable onPress={() => setForwardOpen(false)}>
              <Text className="text-[15px] text-light-text-2">Cancel</Text>
            </Pressable>
            <Text className="text-lg font-bold text-light-text dark:text-dark-text">
              Forward to
            </Text>
            <Pressable
              onPress={handleForwardConfirm}
              disabled={selectedForwardIds.length === 0}
            >
              <Text
                className={`text-[15px] font-semibold ${
                  selectedForwardIds.length ? 'text-nova-green' : 'text-light-text-3'
                }`}
              >
                Send ({selectedForwardIds.length}/5)
              </Text>
            </Pressable>
          </View>
          <FlatList
            data={forwardTargets}
            keyExtractor={(item) => item.id}
            ListEmptyComponent={
              <Text className="px-6 pt-8 text-center text-sm text-light-text-2">
                No other chats to forward to yet.
              </Text>
            }
            renderItem={({ item }) => {
              const selected = selectedForwardIds.includes(item.id);
              return (
                <Pressable
                  onPress={() => {
                    setSelectedForwardIds((prev) => {
                      if (prev.includes(item.id)) return prev.filter((id) => id !== item.id);
                      if (prev.length >= 5) return prev;
                      return [...prev, item.id];
                    });
                  }}
                  className="h-16 flex-row items-center gap-3 border-b border-black/5 px-4 dark:border-white/5"
                >
                  <Avatar
                    name={item.title}
                    color={item.avatarColor || '#16A34A'}
                    uri={item.avatarUrl}
                    size={40}
                  />
                  <Text className="flex-1 text-[16px] font-medium text-light-text dark:text-dark-text">
                    {item.title}
                  </Text>
                  <View
                    className={`h-5 w-5 rounded-full border-2 ${
                      selected
                        ? 'border-nova-green bg-nova-green'
                        : 'border-black/20 dark:border-white/20'
                    }`}
                  />
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
