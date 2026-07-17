import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  Image,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { ArrowLeft, Eye, Trash2 } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useGetUserStatusesQuery,
  useMarkStatusViewedMutation,
  useDeleteStatusMutation,
  useLazyGetStatusViewsQuery,
} from '../../store/api/statusApi';
import { useAppSelector } from '../../store/hooks';
import Avatar from '../../components/ui/Avatar';
import ErrorState from '../../components/ui/ErrorState';
import { formatChatTime } from '../../utils/formatTime';

const ITEM_DURATION_MS = 5000;

export default function StatusViewerScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { width: SCREEN_W } = useWindowDimensions();
  const userId = route.params?.userId;
  const startIndex = route.params?.startIndex || 0;
  const myUserId = useAppSelector((s) => s.auth.user?.id);
  const isMine = String(userId) === String(myUserId);

  const { data, isLoading, isError, refetch } = useGetUserStatusesQuery(userId, {
    skip: !userId,
  });
  const [markViewed] = useMarkStatusViewedMutation();
  const [deleteStatus] = useDeleteStatusMutation();
  const [fetchViews] = useLazyGetStatusViewsQuery();

  const items = data?.statusGroup?.items || [];
  const user = data?.statusGroup?.user;
  const [index, setIndex] = useState(startIndex);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const viewedSetRef = useRef(new Set());
  const timerRef = useRef(null);
  const startRef = useRef(Date.now());
  const elapsedRef = useRef(0);

  const current = items[index] || null;

  useEffect(() => {
    if (items.length && startIndex >= items.length) {
      setIndex(0);
    }
  }, [items.length, startIndex]);

  useEffect(() => {
    if (!current?.id) return undefined;
    if (viewedSetRef.current.has(current.id)) return undefined;
    if (isMine) return undefined;

    viewedSetRef.current.add(current.id);
    markViewed(current.id).catch(() => {
      viewedSetRef.current.delete(current.id);
    });
    return undefined;
  }, [current?.id, isMine, markViewed]);

  useEffect(() => {
    if (!current || paused || isLoading) return undefined;

    startRef.current = Date.now();
    elapsedRef.current = 0;
    setProgress(0);

    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - startRef.current;
      const next = Math.min(1, elapsed / ITEM_DURATION_MS);
      setProgress(next);
      if (next >= 1) {
        clearInterval(timerRef.current);
        goNext();
      }
    }, 50);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [current?.id, paused, isLoading, index]);

  function goNext() {
    if (index < items.length - 1) {
      setIndex((i) => i + 1);
      return;
    }
    navigation.goBack();
  }

  function goPrev() {
    if (index > 0) {
      setIndex((i) => i - 1);
      return;
    }
    navigation.goBack();
  }

  async function handleDelete() {
    if (!current?.id || !isMine) return;
    try {
      await deleteStatus(current.id).unwrap();
      Toast.show({ type: 'success', text1: 'Status deleted' });
      if (items.length <= 1) {
        navigation.goBack();
        return;
      }
      if (index >= items.length - 1) {
        setIndex(Math.max(0, index - 1));
      }
      refetch();
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not delete',
        text2: error?.message || 'Try again.',
      });
    }
  }

  async function handleShowViews() {
    if (!current?.id || !isMine) return;
    try {
      const result = await fetchViews(current.id).unwrap();
      const names = (result.views || [])
        .map((v) => v.user?.displayName || 'User')
        .slice(0, 8)
        .join(', ');
      Toast.show({
        type: 'info',
        text1: `${result.viewCount} view${result.viewCount === 1 ? '' : 's'}`,
        text2: names || 'No views yet',
      });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not load views',
        text2: error?.message || 'Try again.',
      });
    }
  }

  const bg = useMemo(() => {
    if (current?.type === 'image') return '#0B0D10';
    return current?.backgroundColor || '#16A34A';
  }, [current]);

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-black">
        <ActivityIndicator color="#22C55E" />
      </View>
    );
  }

  if (isError || !current) {
    return (
      <View className="flex-1 bg-black" style={{ paddingTop: insets.top }}>
        <ErrorState
          title="Status unavailable"
          subtitle="This status may have expired."
          onRetry={() => (isError ? refetch() : navigation.goBack())}
        />
      </View>
    );
  }

  return (
    <View className="flex-1" style={{ backgroundColor: bg, paddingTop: insets.top }}>
      <View className="absolute inset-0 flex-row">
        <Pressable
          className="flex-1"
          onPressIn={() => setPaused(true)}
          onPressOut={() => setPaused(false)}
          onPress={goPrev}
        />
        <Pressable
          className="flex-1"
          onPressIn={() => setPaused(true)}
          onPressOut={() => setPaused(false)}
          onPress={goNext}
        />
      </View>

      <View className="z-10 px-3 pt-2">
        <View className="mb-3 flex-row gap-1">
          {items.map((item, i) => (
            <View
              key={item.id}
              className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30"
            >
              <View
                className="h-full bg-white"
                style={{
                  width:
                    i < index
                      ? '100%'
                      : i === index
                        ? `${Math.round(progress * 100)}%`
                        : '0%',
                }}
              />
            </View>
          ))}
        </View>

        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => navigation.goBack()}
            className="h-10 w-10 items-center justify-center"
          >
            <ArrowLeft size={22} color="#FFFFFF" strokeWidth={2} />
          </Pressable>
          <Avatar
            name={user?.displayName || 'User'}
            color={user?.avatarColor || '#16A34A'}
            uri={user?.avatarUrl}
            size={36}
          />
          <View className="min-w-0 flex-1">
            <Text numberOfLines={1} className="text-[15px] font-semibold text-white">
              {isMine ? 'My Status' : user?.displayName || 'Status'}
            </Text>
            <Text className="text-[12px] text-white/75">
              {formatChatTime(current.createdAt)}
            </Text>
          </View>
          {isMine ? (
            <>
              <Pressable
                onPress={handleShowViews}
                className="h-10 w-10 items-center justify-center"
              >
                <Eye size={20} color="#FFFFFF" strokeWidth={2} />
              </Pressable>
              <Pressable
                onPress={handleDelete}
                className="h-10 w-10 items-center justify-center"
              >
                <Trash2 size={20} color="#FFFFFF" strokeWidth={2} />
              </Pressable>
            </>
          ) : null}
        </View>
      </View>

      <View
        pointerEvents="none"
        className="z-0 flex-1 items-center justify-center px-6"
      >
        {current.type === 'image' && current.mediaUrl ? (
          <Image
            source={{ uri: current.mediaUrl }}
            style={{ width: SCREEN_W, height: '70%' }}
            resizeMode="contain"
          />
        ) : (
          <Text className="text-center text-[28px] font-bold leading-9 text-white">
            {current.text}
          </Text>
        )}
        {current.type === 'image' && current.text ? (
          <Text className="mt-4 text-center text-[16px] text-white/90">
            {current.text}
          </Text>
        ) : null}
      </View>

      {isMine ? (
        <View
          className="z-10 items-center pb-4"
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}
        >
          <View className="flex-row items-center gap-2 rounded-full bg-black/35 px-3 py-1.5">
            <Eye size={14} color="#FFFFFF" strokeWidth={2} />
            <Text className="text-[12px] text-white">
              {current.viewCount || 0} views
            </Text>
          </View>
        </View>
      ) : (
        <View style={{ height: insets.bottom + 12 }} />
      )}
    </View>
  );
}
