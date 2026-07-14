import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, Animated } from 'react-native';
import { Mic, Trash2, Send } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getMaxVoiceDurationMs } from '../../services/media/voiceRecorder';

function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function WaveBars({ samples, color }) {
  const bars = samples?.length ? samples : Array.from({ length: 24 }, () => 0.25);
  return (
    <View className="h-8 flex-1 flex-row items-center justify-center gap-0.5 px-2">
      {bars.slice(-40).map((value, index) => (
        <View
          key={`wave_${index}`}
          style={{
            width: 3,
            height: Math.max(4, Math.round(value * 28)),
            borderRadius: 2,
            backgroundColor: color,
            opacity: 0.55 + value * 0.45,
          }}
        />
      ))}
    </View>
  );
}

export default function VoiceRecordingOverlay({
  visible,
  durationMs = 0,
  waveform = [],
  onCancel,
  onSend,
}) {
  const insets = useSafeAreaInsets();
  const pulse = useRef(new Animated.Value(1)).current;
  const [slideHint, setSlideHint] = useState(true);
  const maxMs = getMaxVoiceDurationMs();

  useEffect(() => {
    if (!visible) return undefined;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.12, duration: 450, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 450, useNativeDriver: true }),
      ]),
    );
    animation.start();
    const timer = setTimeout(() => setSlideHint(false), 1800);
    return () => {
      animation.stop();
      clearTimeout(timer);
    };
  }, [visible, pulse]);

  const remainingLabel = useMemo(() => {
    if (durationMs < maxMs - 10000) return null;
    return `${formatDuration(Math.max(0, maxMs - durationMs))} left`;
  }, [durationMs, maxMs]);

  if (!visible) return null;

  return (
    <View
      className="absolute inset-x-0 bottom-0 z-20 border-t border-black/10 bg-[#0B0D10] px-4 pt-4 dark:border-white/10"
      style={{ paddingBottom: Math.max(insets.bottom, 16) }}
    >
      <View className="mb-3 flex-row items-center justify-between">
        <Text className="text-[13px] font-medium text-white/70">
          {slideHint ? 'Recording… tap trash to cancel' : 'Voice note'}
        </Text>
        {remainingLabel ? (
          <Text className="text-[12px] font-semibold text-nova-orange">{remainingLabel}</Text>
        ) : null}
      </View>

      <View className="mb-4 flex-row items-center gap-3 rounded-2xl bg-white/5 px-3 py-3">
        <Animated.View style={{ transform: [{ scale: pulse }] }}>
          <View className="h-11 w-11 items-center justify-center rounded-full bg-nova-red">
            <Mic size={20} color="#FFFFFF" strokeWidth={2.2} />
          </View>
        </Animated.View>
        <Text className="w-14 text-[16px] font-semibold tabular-nums text-white">
          {formatDuration(durationMs)}
        </Text>
        <WaveBars samples={waveform} color="#22C55E" />
      </View>

      <View className="flex-row items-center justify-between">
        <Pressable
          accessibilityLabel="Cancel recording"
          onPress={onCancel}
          className="h-12 w-12 items-center justify-center rounded-full bg-white/10"
        >
          <Trash2 size={20} color="#F87171" strokeWidth={2} />
        </Pressable>
        <Pressable
          accessibilityLabel="Send voice note"
          onPress={onSend}
          className="h-14 w-14 items-center justify-center rounded-full bg-nova-green-dark"
        >
          <Send size={22} color="#FFFFFF" strokeWidth={2.4} />
        </Pressable>
      </View>
    </View>
  );
}
