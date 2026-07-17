import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, Image, ActivityIndicator, useWindowDimensions } from 'react-native';
import { Audio } from 'expo-av';
import { Star, Play, Pause } from 'lucide-react-native';
import DeliveryTicks from './DeliveryTicks';
import ReplyQuote from './ReplyQuote';
import ReactionBar from './ReactionBar';
import { clamp } from '../../utils/responsive';

function formatBubbleTime(dateStr) {
  if (!dateStr) return '';
  try {
    return new Date(dateStr).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatVoiceDuration(ms) {
  const totalSeconds = Math.max(0, Math.round((ms || 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function VoiceBubbleBody({ message, mine }) {
  const [playing, setPlaying] = useState(false);
  const soundRef = useRef(null);
  const uri = message?.metadata?.secureUrl || message?.metadata?.localUri;
  const waveform = message?.metadata?.waveform || [];
  const durationMs = message?.metadata?.durationMs || 0;

  useEffect(
    () => () => {
      if (soundRef.current) {
        soundRef.current.unloadAsync().catch(() => {});
        soundRef.current = null;
      }
    },
    [],
  );

  async function togglePlay() {
    if (!uri) return;
    try {
      if (playing && soundRef.current) {
        await soundRef.current.stopAsync();
        setPlaying(false);
        return;
      }
      if (soundRef.current) {
        await soundRef.current.unloadAsync();
        soundRef.current = null;
      }
      const { sound } = await Audio.Sound.createAsync(
        { uri },
        { shouldPlay: true },
        (status) => {
          if (status?.didJustFinish) {
            setPlaying(false);
          }
        },
      );
      soundRef.current = sound;
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  }

  return (
    <View className="min-w-[140px] max-w-full flex-row items-center gap-2 py-1">
      <Pressable
        accessibilityLabel={playing ? 'Pause voice note' : 'Play voice note'}
        onPress={togglePlay}
        className={`h-9 w-9 items-center justify-center rounded-full ${
          mine ? 'bg-white/20' : 'bg-black/10 dark:bg-white/10'
        }`}
      >
        {playing ? (
          <Pause size={16} color={mine ? '#FFFFFF' : '#0B0D10'} fill={mine ? '#FFFFFF' : '#0B0D10'} />
        ) : (
          <Play size={16} color={mine ? '#FFFFFF' : '#0B0D10'} fill={mine ? '#FFFFFF' : '#0B0D10'} />
        )}
      </Pressable>
      <View className="h-7 flex-1 flex-row items-center gap-0.5">
        {(waveform.length ? waveform : Array.from({ length: 28 }, () => 0.3))
          .slice(0, 28)
          .map((value, index) => (
            <View
              key={`vb_${index}`}
              style={{
                width: 2.5,
                height: Math.max(4, Math.round(value * 22)),
                borderRadius: 1.5,
                backgroundColor: mine ? 'rgba(255,255,255,0.75)' : '#6B7280',
              }}
            />
          ))}
      </View>
      <Text className={`text-[11px] ${mine ? 'text-white/80' : 'text-light-text-2 dark:text-dark-text-2'}`}>
        {formatVoiceDuration(durationMs)}
      </Text>
    </View>
  );
}

export default function MessageBubble({
  message,
  mine = false,
  myUserId = null,
  onLongPress,
  onToggleReaction,
  onPressMedia,
}) {
  const { width: windowWidth } = useWindowDimensions();
  const mediaSize = clamp(Math.floor(windowWidth * 0.58), 140, 220);

  const timeLabel = useMemo(
    () => formatBubbleTime(message?.createdAt),
    [message?.createdAt],
  );

  const deleted = Boolean(message?.deletedForEveryone);
  const type = message?.type || 'text';

  if (type === 'system' && !deleted) {
    let label = message?.text || message?.plaintextPreview || '';
    const actorId = message?.metadata?.actorId;
    if (myUserId && actorId && String(actorId) === String(myUserId)) {
      if (label.includes(' created this group')) {
        label = 'You created this group';
      } else {
        const actorName = label.split(/\s+/)[0];
        if (actorName && actorName !== 'Only' && actorName !== 'Everyone') {
          label = label.replace(actorName, 'You');
        }
      }
    }
    return (
      <View className="mb-2 w-full items-center px-6">
        <Text className="rounded-full bg-light-surface2 px-3 py-1 text-center text-[12px] text-light-text-2 dark:bg-dark-surface2 dark:text-dark-text-2">
          {label}
        </Text>
      </View>
    );
  }

  const uploadProgress =
    typeof message?.metadata?.uploadProgress === 'number'
      ? message.metadata.uploadProgress
      : null;
  const imageUri = message?.metadata?.secureUrl || message?.metadata?.localUri;
  const bubbleClass = mine
    ? 'self-end bg-nova-green-dark rounded-tl-[18px] rounded-tr-[18px] rounded-bl-[18px] rounded-br-[4px]'
    : 'self-start bg-light-bubble dark:bg-dark-bubble rounded-tl-[18px] rounded-tr-[18px] rounded-bl-[4px] rounded-br-[18px]';

  const textClass = mine
    ? 'text-white'
    : 'text-light-text dark:text-dark-text';

  return (
    <Pressable
      onLongPress={() => onLongPress?.(message)}
      delayLongPress={250}
      className={`mb-1.5 max-w-[85%] px-1 ${mine ? 'items-end' : 'items-start'}`}
    >
      <View className={`overflow-hidden px-3 py-2 ${bubbleClass}`}>
        {message?.replyTo ? <ReplyQuote replyTo={message.replyTo} mine={mine} /> : null}
        {message?.forwardedFromMessageId ? (
          <Text
            className={`mb-1 text-[11px] font-medium ${
              mine ? 'text-white/75' : 'text-light-text-3 dark:text-dark-text-3'
            }`}
          >
            Forwarded
          </Text>
        ) : null}

        {deleted ? (
          <Text className={`text-[15px] leading-5 italic opacity-80 ${textClass}`}>
            This message was deleted
          </Text>
        ) : type === 'image' ? (
          <Pressable onPress={() => onPressMedia?.(message)} className="overflow-hidden rounded-xl">
            {imageUri ? (
              <Image
                source={{ uri: imageUri }}
                style={{ width: mediaSize, height: mediaSize, borderRadius: 12 }}
                resizeMode="cover"
              />
            ) : (
              <View
                className="items-center justify-center rounded-xl bg-black/20"
                style={{ width: mediaSize, height: Math.round(mediaSize * 0.72) }}
              >
                <ActivityIndicator color="#22C55E" />
              </View>
            )}
            {uploadProgress != null && uploadProgress < 1 ? (
              <View className="absolute inset-0 items-center justify-center rounded-xl bg-black/45">
                <Text className="text-[13px] font-semibold text-white">
                  {Math.round(uploadProgress * 100)}%
                </Text>
              </View>
            ) : null}
          </Pressable>
        ) : type === 'voice' ? (
          <VoiceBubbleBody message={message} mine={mine} />
        ) : (
          <Text
            className={`text-[15px] leading-5 ${textClass} ${
              message?.decryptFailed ? 'italic opacity-70' : ''
            }`}
          >
            {message?.text || ''}
          </Text>
        )}

        <View className="mt-1 flex-row items-center justify-end gap-1">
          {message?.isStarred ? (
            <Star size={11} color={mine ? '#FEF08A' : '#CA8A04'} fill={mine ? '#FEF08A' : '#CA8A04'} />
          ) : null}
          <Text
            className={`text-[10px] ${
              mine ? 'text-white/75' : 'text-light-text-3 dark:text-dark-text-3'
            }`}
          >
            {timeLabel}
          </Text>
          <DeliveryTicks status={message?.status} mine={mine} />
        </View>
      </View>
      {!deleted ? (
        <ReactionBar
          compact
          reactions={message?.reactions || []}
          onToggleReaction={onToggleReaction}
        />
      ) : null}
    </Pressable>
  );
}
