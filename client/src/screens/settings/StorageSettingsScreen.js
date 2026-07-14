import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { ArrowLeft, HardDrive, Trash2 } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorState from '../../components/ui/ErrorState';
import {
  clearMediaCache,
  getMediaCacheStats,
} from '../../services/media/mediaCache';

export default function StorageSettingsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [stats, setStats] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const loadStats = useCallback(async () => {
    setIsLoading(true);
    setIsError(false);
    try {
      const next = await getMediaCacheStats();
      setStats(next);
    } catch (error) {
      setStats(null);
      setIsError(true);
      Toast.show({
        type: 'error',
        text1: 'Could not load storage',
        text2: error?.message || 'Try again.',
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const isEmpty =
    Boolean(stats) &&
    stats.bytes === 0 &&
    stats.fileCount === 0 &&
    stats.memoryEntries === 0;

  async function runClearCache() {
    setIsClearing(true);
    try {
      await clearMediaCache();
      const next = await getMediaCacheStats();
      setStats(next);
      Toast.show({
        type: 'success',
        text1: 'Cache cleared',
        text2: 'Temporary media files were removed from this device.',
      });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not clear cache',
        text2: error?.message || 'Try again.',
      });
    } finally {
      setIsClearing(false);
    }
  }

  function handleClearPress() {
    if (isClearing || isEmpty) return;

    Alert.alert(
      'Clear media cache?',
      'Downloaded previews and temporary media files will be removed. Your chats and messages stay on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: () => {
            runClearCache();
          },
        },
      ]
    );
  }

  if (isLoading && !stats) {
    return (
      <View className="flex-1 items-center justify-center bg-light-bg dark:bg-dark-bg">
        <ActivityIndicator size="large" color="#22C55E" />
      </View>
    );
  }

  if (isError && !stats) {
    return (
      <View className="flex-1 bg-light-bg dark:bg-dark-bg" style={{ paddingTop: insets.top }}>
        <View className="h-14 flex-row items-center border-b border-black/5 px-2 dark:border-white/5">
          <Pressable
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            className="h-11 w-11 items-center justify-center"
          >
            <ArrowLeft size={22} color="#22C55E" strokeWidth={2.5} />
          </Pressable>
          <Text className="flex-1 text-center text-[17px] font-semibold text-light-text dark:text-dark-text">
            Storage
          </Text>
          <View className="w-11" />
        </View>
        <ErrorState
          title="Could not read storage"
          subtitle="Media cache details are unavailable right now."
          onRetry={loadStats}
        />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-light-bg dark:bg-dark-bg" style={{ paddingTop: insets.top }}>
      <View className="h-14 flex-row items-center border-b border-black/5 px-2 dark:border-white/5">
        <Pressable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          className="h-11 w-11 items-center justify-center"
        >
          <ArrowLeft size={22} color="#22C55E" strokeWidth={2.5} />
        </Pressable>
        <Text className="flex-1 text-center text-[17px] font-semibold text-light-text dark:text-dark-text">
          Storage
        </Text>
        <View className="w-11" />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <View className="mx-4 mt-4 rounded-2xl bg-light-surface px-4 py-4 dark:bg-dark-surface">
          <View className="mb-3 flex-row items-center gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-2xl bg-nova-green-dark/10">
              <HardDrive size={22} color="#16A34A" strokeWidth={2.25} />
            </View>
            <View className="flex-1">
              <Text className="text-[15px] font-semibold text-light-text dark:text-dark-text">
                Media cache
              </Text>
              <Text className="mt-0.5 text-[13px] leading-5 text-light-text-2 dark:text-dark-text-2">
                Approximate space used by temporary media on this device
              </Text>
            </View>
          </View>

          <Text className="text-[28px] font-bold tracking-tight text-light-text dark:text-dark-text">
            {stats?.formattedBytes || '0 B'}
          </Text>
          <Text className="mt-1 text-[13px] text-light-text-2 dark:text-dark-text-2">
            {isEmpty
              ? 'No cached media right now'
              : `${stats.fileCount} file${stats.fileCount === 1 ? '' : 's'}${
                  stats.memoryEntries
                    ? ` · ${stats.memoryEntries} in-memory URL${
                        stats.memoryEntries === 1 ? '' : 's'
                      }`
                    : ''
                }`}
          </Text>
          <Text className="mt-3 text-[12px] leading-5 text-light-text-2 dark:text-dark-text-2">
            Soft limit {stats?.formattedMaxBytes || '512 MB'} for showcase demos. Chats,
            SQLite message history, and cloud media stay untouched.
          </Text>
          {!stats?.available ? (
            <Text className="mt-2 text-[12px] leading-5 text-amber-600 dark:text-amber-400">
              Disk cache is unavailable in this runtime. In-memory URL cache can still be
              cleared.
            </Text>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear media cache"
          disabled={isClearing || isEmpty}
          onPress={handleClearPress}
          className={`mx-4 mt-4 flex-row items-center gap-3 rounded-2xl px-4 py-4 ${
            isClearing || isEmpty
              ? 'bg-light-surface opacity-50 dark:bg-dark-surface'
              : 'bg-light-surface active:opacity-90 dark:bg-dark-surface'
          }`}
        >
          <View className="h-11 w-11 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-950/40">
            {isClearing ? (
              <ActivityIndicator size="small" color="#EF4444" />
            ) : (
              <Trash2 size={20} color="#EF4444" strokeWidth={2.25} />
            )}
          </View>
          <View className="flex-1">
            <Text className="text-[15px] font-semibold text-red-600 dark:text-red-400">
              Clear cache
            </Text>
            <Text className="mt-0.5 text-[13px] leading-5 text-light-text-2 dark:text-dark-text-2">
              {isEmpty
                ? 'Nothing to clear'
                : 'Remove temporary previews and downloaded media files'}
            </Text>
          </View>
        </Pressable>
      </ScrollView>
    </View>
  );
}
