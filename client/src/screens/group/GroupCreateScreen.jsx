import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { ArrowLeft, Check, Users } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useListContactsQuery } from '../../store/api/contactsApi';
import { useCreateGroupMutation } from '../../store/api/groupsApi';
import { useTheme } from '../../app/providers/ThemeProvider';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';

const MAX_SELECT = 49;

function ContactSelectRow({ contact, selected, onToggle, theme }) {
  const user = contact.user || {};
  const name = contact.displayName || contact.localName || user.displayName || 'NovaChat user';
  const peerUserId = contact.contactUserId || contact.user?.id;

  if (!peerUserId) return null;

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`Select ${name}`}
      onPress={() => onToggle(peerUserId)}
      className="h-[72px] flex-row items-center gap-3 border-b border-black/5 px-4 active:bg-light-surface dark:border-white/5 dark:active:bg-dark-surface"
    >
      <Avatar
        name={name}
        color={user.avatarColor || '#16A34A'}
        uri={user.avatarUrl}
        size={48}
      />
      <View className="min-w-0 flex-1">
        <Text
          numberOfLines={1}
          className="text-[17px] font-semibold tracking-tight text-light-text dark:text-dark-text"
        >
          {name}
        </Text>
        <Text
          numberOfLines={1}
          className="mt-0.5 text-[13px] text-light-text-2 dark:text-dark-text-2"
        >
          {user.aboutText || 'Hey there! I am using NovaChat.'}
        </Text>
      </View>
      <View
        className={`h-6 w-6 items-center justify-center rounded-full border-2 ${
          selected
            ? 'border-nova-green bg-nova-green'
            : 'border-black/20 dark:border-white/20'
        }`}
      >
        {selected ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
      </View>
    </Pressable>
  );
}

function SkeletonList() {
  return (
    <View className="px-4 pt-2">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <View key={i} className="h-[72px] flex-row items-center gap-3">
          <View className="h-12 w-12 rounded-full bg-light-surface2 dark:bg-dark-surface2" />
          <View className="flex-1 gap-2">
            <View className="h-4 w-40 rounded bg-light-surface2 dark:bg-dark-surface2" />
            <View className="h-3 w-28 rounded bg-light-surface2 dark:bg-dark-surface2" />
          </View>
        </View>
      ))}
    </View>
  );
}

export default function GroupCreateScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors: theme } = useTheme();
  const { data, isLoading, isError, refetch, isFetching } = useListContactsQuery();
  const [createGroup, { isLoading: isCreating }] = useCreateGroupMutation();

  const [name, setName] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

  const contacts = useMemo(
    () => (data?.contacts || []).filter((c) => c.contactUserId || c.user?.id),
    [data?.contacts],
  );

  function toggleMember(userId) {
    setSelectedIds((prev) => {
      if (prev.includes(userId)) {
        return prev.filter((id) => id !== userId);
      }
      if (prev.length >= MAX_SELECT) {
        Toast.show({
          type: 'info',
          text1: 'Member limit',
          text2: `You can add up to ${MAX_SELECT} people.`,
        });
        return prev;
      }
      return [...prev, userId];
    });
  }

  async function handleCreate() {
    const trimmed = name.trim();
    if (!trimmed) {
      Toast.show({ type: 'error', text1: 'Group name required' });
      return;
    }
    if (selectedIds.length < 1) {
      Toast.show({
        type: 'error',
        text1: 'Add members',
        text2: 'Select at least one contact.',
      });
      return;
    }

    try {
      const result = await createGroup({
        name: trimmed,
        memberIds: selectedIds,
      }).unwrap();

      navigation.replace('Chat', {
        chatId: result.chat.id,
        title: result.chat.title || trimmed,
      });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not create group',
        text2: error?.message || 'Try again.',
      });
    }
  }

  let body = null;
  if (isLoading) {
    body = <SkeletonList />;
  } else if (isError) {
    body = (
      <ErrorState
        title="Couldn't load contacts"
        subtitle="Check your connection and try again."
        onRetry={refetch}
      />
    );
  } else if (contacts.length === 0) {
    body = (
      <EmptyState
        title="No contacts yet"
        subtitle="Add contacts first, then create a group."
        icon={<Users size={36} color="#16A34A" strokeWidth={2} />}
      />
    );
  } else {
    body = (
      <FlatList
        data={contacts}
        keyExtractor={(item) => item.id}
        refreshing={isFetching && !isLoading}
        onRefresh={refetch}
        renderItem={({ item }) => {
          const peerUserId = item.contactUserId || item.user?.id;
          return (
            <ContactSelectRow
              contact={item}
              selected={selectedIds.includes(peerUserId)}
              onToggle={toggleMember}
              theme={theme}
            />
          );
        }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
      />
    );
  }

  return (
    <View className="flex-1 bg-light-bg dark:bg-dark-bg" style={{ paddingTop: insets.top }}>
      <View className="h-[60px] flex-row items-center gap-1 px-2">
        <Pressable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          className="h-11 w-11 items-center justify-center"
        >
          <ArrowLeft size={22} color={theme.text} strokeWidth={2} />
        </Pressable>
        <View className="min-w-0 flex-1">
          <Text className="text-xl font-bold tracking-tight text-light-text dark:text-dark-text">
            New group
          </Text>
          <Text className="text-[12px] text-light-text-2 dark:text-dark-text-2">
            {selectedIds.length} selected
          </Text>
        </View>
      </View>

      <View className="border-b border-black/5 px-4 pb-4 dark:border-white/5">
        <Text className="mb-2 text-[13px] font-medium text-light-text-2 dark:text-dark-text-2">
          Group name
        </Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="e.g. Team Nova"
          placeholderTextColor={theme.textTertiary}
          maxLength={60}
          className="h-14 rounded-2xl bg-light-surface px-4 text-[16px] text-light-text dark:bg-dark-surface dark:text-dark-text"
        />
      </View>

      <Text className="px-4 pb-1 pt-3 text-[13px] font-semibold uppercase tracking-wide text-light-text-3 dark:text-dark-text-3">
        Members
      </Text>

      <View className="flex-1">{body}</View>

      <View
        className="border-t border-black/5 px-4 pt-3 dark:border-white/5"
        style={{ paddingBottom: Math.max(insets.bottom, 12) }}
      >
        <Button
          label="Create group"
          onPress={handleCreate}
          loading={isCreating}
          disabled={isCreating || !name.trim() || selectedIds.length < 1}
        />
      </View>
    </View>
  );
}
