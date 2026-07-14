import React, { useMemo } from 'react';
import { View, Text, FlatList, Pressable } from 'react-native';
import { Plus, CircleDot } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGetStatusFeedQuery } from '../../store/api/statusApi';
import { useAppSelector } from '../../store/hooks';
import Avatar from '../../components/ui/Avatar';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';
import { formatChatTime } from '../../utils/formatTime';

function StatusRing({ children, seen = false, size = 56 }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        padding: 2.5,
        backgroundColor: seen ? 'rgba(156,163,175,0.55)' : undefined,
      }}
      className={seen ? '' : 'bg-nova-green'}
    >
      <View
        className="overflow-hidden bg-light-bg dark:bg-dark-bg"
        style={{
          width: size - 5,
          height: size - 5,
          borderRadius: (size - 5) / 2,
          padding: 2,
        }}
      >
        {children}
      </View>
    </View>
  );
}

function SectionLabel({ label }) {
  return (
    <Text className="px-5 pb-1 pt-3 text-[13px] font-semibold uppercase tracking-wide text-light-text-3 dark:text-dark-text-3">
      {label}
    </Text>
  );
}

function SkeletonBody() {
  return (
    <View>
      <View className="flex-row items-center gap-3.5 border-b border-black/5 px-5 py-4 dark:border-white/5">
        <View className="h-14 w-14 rounded-full bg-light-surface2 dark:bg-dark-surface2" />
        <View className="flex-1 gap-2">
          <View className="h-3.5 w-1/2 rounded bg-light-surface2 dark:bg-dark-surface2" />
          <View className="h-3 w-2/3 rounded bg-light-surface2 dark:bg-dark-surface2" />
        </View>
      </View>
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} className="flex-row items-center gap-3.5 px-5 py-3">
          <View className="h-13 w-13 rounded-full bg-light-surface2 dark:bg-dark-surface2" />
          <View className="flex-1 gap-2">
            <View className="h-3.5 w-2/5 rounded bg-light-surface2 dark:bg-dark-surface2" />
            <View className="h-3 w-1/3 rounded bg-light-surface2 dark:bg-dark-surface2" />
          </View>
        </View>
      ))}
    </View>
  );
}

function StatusRow({ group, seen = false, onPress }) {
  const name = group.user?.displayName || 'NovaChat user';
  const latest = group.items?.[group.items.length - 1];

  return (
    <Pressable
      onPress={() => onPress(group)}
      className="flex-row items-center gap-3.5 border-b border-black/5 px-5 py-2.5 active:bg-light-surface dark:border-white/5 dark:active:bg-dark-surface"
    >
      <StatusRing seen={seen} size={52}>
        <Avatar
          name={name}
          color={group.user?.avatarColor || '#16A34A'}
          uri={group.user?.avatarUrl}
          size={44}
        />
      </StatusRing>
      <View className="min-w-0 flex-1">
        <Text
          numberOfLines={1}
          className="mb-0.5 text-[16px] font-semibold tracking-tight text-light-text dark:text-dark-text"
        >
          {name}
        </Text>
        <Text className="text-[13px] text-light-text-2 dark:text-dark-text-2">
          {formatChatTime(latest?.createdAt || group.latestAt)}
        </Text>
      </View>
    </Pressable>
  );
}

export default function StatusTabScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const me = useAppSelector((s) => s.auth.user);
  const { data, isLoading, isError, refetch, isFetching } = useGetStatusFeedQuery();

  const myStatus = data?.myStatus;
  const recent = data?.recent || [];
  const viewed = data?.viewed || [];
  const hasOthers = recent.length > 0 || viewed.length > 0;

  const mySubtitle = useMemo(() => {
    if (!myStatus?.items?.length) return 'Tap to add a status update';
    const latest = myStatus.items[myStatus.items.length - 1];
    return formatChatTime(latest?.createdAt) || 'Tap to view';
  }, [myStatus]);

  function openCreate() {
    navigation.navigate('StatusCreate');
  }

  function openViewer(group, isMine = false) {
    if (!group?.items?.length) {
      if (isMine) openCreate();
      return;
    }
    navigation.navigate('StatusViewer', {
      userId: group.userId,
      startIndex: 0,
    });
  }

  let body = null;
  if (isLoading) {
    body = <SkeletonBody />;
  } else if (isError) {
    body = (
      <ErrorState
        title="Couldn't load status"
        subtitle="Check your connection and try again."
        onRetry={refetch}
      />
    );
  } else if (!myStatus?.items?.length && !hasOthers) {
    body = (
      <View className="flex-1">
        <SectionLabel label="My Status" />
        <Pressable
          onPress={openCreate}
          className="flex-row items-center gap-3.5 border-b border-black/5 px-5 py-3 active:bg-light-surface dark:border-white/5 dark:active:bg-dark-surface"
        >
          <View className="relative">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-nova-green">
              <Avatar
                name={me?.displayName || 'You'}
                color={me?.avatarColor || '#16A34A'}
                uri={me?.avatarUrl}
                size={56}
              />
            </View>
            <View className="absolute bottom-0 right-0 h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-light-bg bg-nova-green dark:border-dark-bg">
              <Plus size={12} color="#FFFFFF" strokeWidth={3} />
            </View>
          </View>
          <View>
            <Text className="text-[16px] font-semibold text-light-text dark:text-dark-text">
              My Status
            </Text>
            <Text className="mt-0.5 text-[13px] text-light-text-2 dark:text-dark-text-2">
              Tap to add a status update
            </Text>
          </View>
        </Pressable>
        <EmptyState
          title="No status updates"
          subtitle="Your contacts' status updates will appear here. Share your own moment!"
          icon={<CircleDot size={44} color="#16A34A" strokeWidth={1.5} />}
        />
      </View>
    );
  } else {
    const rows = [];
    rows.push({ type: 'my' });
    if (recent.length) {
      rows.push({ type: 'label', label: 'Recent' });
      recent.forEach((g) => rows.push({ type: 'group', group: g, seen: false }));
    }
    if (viewed.length) {
      rows.push({ type: 'label', label: 'Viewed' });
      viewed.forEach((g) => rows.push({ type: 'group', group: g, seen: true }));
    }

    body = (
      <FlatList
        data={rows}
        keyExtractor={(item, index) => {
          if (item.type === 'my') return 'my';
          if (item.type === 'label') return `label_${item.label}`;
          return item.group.userId || String(index);
        }}
        refreshing={isFetching && !isLoading}
        onRefresh={refetch}
        ListHeaderComponent={null}
        renderItem={({ item }) => {
          if (item.type === 'label') {
            return <SectionLabel label={item.label} />;
          }
          if (item.type === 'my') {
            const hasItems = Boolean(myStatus?.items?.length);
            return (
              <View>
                <SectionLabel label="My Status" />
                <Pressable
                  onPress={() =>
                    hasItems ? openViewer(myStatus, true) : openCreate()
                  }
                  onLongPress={hasItems ? openCreate : undefined}
                  className="flex-row items-center gap-3.5 border-b border-black/5 px-5 py-3 active:bg-light-surface dark:border-white/5 dark:active:bg-dark-surface"
                >
                  <View className="relative">
                    {hasItems ? (
                      <StatusRing seen={false} size={56}>
                        <Avatar
                          name={me?.displayName || 'You'}
                          color={me?.avatarColor || '#16A34A'}
                          uri={me?.avatarUrl}
                          size={48}
                        />
                      </StatusRing>
                    ) : (
                      <Avatar
                        name={me?.displayName || 'You'}
                        color={me?.avatarColor || '#16A34A'}
                        uri={me?.avatarUrl}
                        size={56}
                      />
                    )}
                    <Pressable
                      onPress={openCreate}
                      className="absolute bottom-0 right-0 h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-light-bg bg-nova-green dark:border-dark-bg"
                    >
                      <Plus size={12} color="#FFFFFF" strokeWidth={3} />
                    </Pressable>
                  </View>
                  <View className="min-w-0 flex-1">
                    <Text className="text-[16px] font-semibold text-light-text dark:text-dark-text">
                      My Status
                    </Text>
                    <Text className="mt-0.5 text-[13px] text-light-text-2 dark:text-dark-text-2">
                      {mySubtitle}
                    </Text>
                  </View>
                </Pressable>
              </View>
            );
          }
          return (
            <StatusRow
              group={item.group}
              seen={item.seen}
              onPress={(group) => openViewer(group)}
            />
          );
        }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      />
    );
  }

  return (
    <View className="flex-1 bg-light-bg dark:bg-dark-bg" style={{ paddingTop: insets.top }}>
      <View className="h-[56px] flex-row items-center px-5">
        <Text className="text-[24px] font-bold tracking-tight text-light-text dark:text-dark-text">
          Status
        </Text>
      </View>
      <View className="flex-1">{body}</View>
    </View>
  );
}
