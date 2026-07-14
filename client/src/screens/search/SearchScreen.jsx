import React, { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import { ArrowLeft, Search, MessageSquare, Users } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSearchQuery } from '../../store/api/searchApi';
import { useCreateDirectChatMutation, useListChatsQuery } from '../../store/api/chatsApi';
import { useTheme } from '../../app/providers/ThemeProvider';
import Avatar from '../../components/ui/Avatar';
import SearchBar from '../../components/ui/SearchBar';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';
import { searchMessagesLocal } from '../../services/storage/messageRepository';

function SectionHeader({ title }) {
  return (
    <View className="border-b border-black/5 bg-light-bg px-4 pb-2 pt-4 dark:border-white/5 dark:bg-dark-bg">
      <Text className="text-[11px] font-semibold uppercase tracking-wide text-light-text-3 dark:text-dark-text-3">
        {title}
      </Text>
    </View>
  );
}

function SearchSkeleton() {
  return (
    <View className="px-4 pt-2">
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} className="h-[72px] flex-row items-center gap-3">
          <View className="h-12 w-12 rounded-full bg-light-surface2 dark:bg-dark-surface2" />
          <View className="flex-1 gap-2">
            <View className="h-4 w-40 rounded bg-light-surface2 dark:bg-dark-surface2" />
            <View className="h-3 w-56 rounded bg-light-surface2 dark:bg-dark-surface2" />
          </View>
        </View>
      ))}
    </View>
  );
}

export default function SearchScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors: theme } = useTheme();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query.trim());
  const [localMessages, setLocalMessages] = useState([]);
  const [localLoading, setLocalLoading] = useState(false);
  const [openingContactId, setOpeningContactId] = useState(null);

  const {
    data,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useSearchQuery(
    { q: deferredQuery, limit: 20 },
    { skip: deferredQuery.length < 1 },
  );

  const { data: chatsData } = useListChatsQuery({ filter: 'active' });
  const [createDirectChat] = useCreateDirectChatMutation();

  const chatTitleById = useMemo(() => {
    const map = {};
    for (const chat of chatsData?.chats || []) {
      map[chat.id] = chat.title;
    }
    for (const chat of data?.chats || []) {
      map[chat.id] = chat.title;
    }
    return map;
  }, [chatsData?.chats, data?.chats]);

  useEffect(() => {
    let cancelled = false;

    async function runLocalSearch() {
      if (deferredQuery.length < 1) {
        setLocalMessages([]);
        setLocalLoading(false);
        return;
      }

      setLocalLoading(true);
      try {
        const rows = await searchMessagesLocal(deferredQuery, { limit: 30 });
        if (!cancelled) setLocalMessages(rows);
      } catch {
        if (!cancelled) {
          setLocalMessages([]);
          Toast.show({
            type: 'error',
            text1: 'Message search failed',
            text2: 'Could not search local messages.',
          });
        }
      } finally {
        if (!cancelled) setLocalLoading(false);
      }
    }

    runLocalSearch();
    return () => {
      cancelled = true;
    };
  }, [deferredQuery]);

  const listData = useMemo(() => {
    if (deferredQuery.length < 1) return [];

    const rows = [];
    const chats = data?.chats || [];
    const contacts = data?.contacts || [];

    if (chats.length > 0) {
      rows.push({ kind: 'header', id: 'hdr-chats', title: 'Chats' });
      for (const chat of chats) {
        rows.push({ kind: 'chat', id: `chat-${chat.id}`, chat });
      }
    }

    if (contacts.length > 0) {
      rows.push({ kind: 'header', id: 'hdr-contacts', title: 'Contacts' });
      for (const contact of contacts) {
        rows.push({ kind: 'contact', id: `contact-${contact.id}`, contact });
      }
    }

    if (localMessages.length > 0) {
      rows.push({ kind: 'header', id: 'hdr-messages', title: 'Messages' });
      for (const message of localMessages) {
        rows.push({ kind: 'message', id: `msg-${message.id}`, message });
      }
    }

    return rows;
  }, [data?.chats, data?.contacts, deferredQuery, localMessages]);

  const openChat = useCallback(
    (chat) => {
      Keyboard.dismiss();
      navigation.navigate('Chat', {
        chatId: chat.id,
        title: chat.title,
        peer: chat.peer,
      });
    },
    [navigation],
  );

  const openContact = useCallback(
    async (contact) => {
      const peerUserId = contact.contactUserId || contact.user?.id;
      if (!peerUserId) {
        Toast.show({
          type: 'error',
          text1: 'Contact unavailable',
          text2: 'This contact is not linked to a NovaChat user.',
        });
        return;
      }

      setOpeningContactId(contact.id);
      try {
        const result = await createDirectChat({
          type: 'direct',
          userId: peerUserId,
        }).unwrap();
        Keyboard.dismiss();
        navigation.navigate('Chat', {
          chatId: result.chat.id,
          title: result.chat.title,
          peer: result.chat.peer,
        });
      } catch (error) {
        Toast.show({
          type: 'error',
          text1: 'Could not open chat',
          text2: error?.message || 'Try again.',
        });
      } finally {
        setOpeningContactId(null);
      }
    },
    [createDirectChat, navigation],
  );

  const openMessage = useCallback(
    (message) => {
      Keyboard.dismiss();
      navigation.navigate('Chat', {
        chatId: message.chatId,
        title: chatTitleById[message.chatId] || 'Chat',
      });
    },
    [chatTitleById, navigation],
  );

  const showIdle = deferredQuery.length < 1;
  const remoteBusy = deferredQuery.length >= 1 && (isLoading || isFetching);
  const showSkeleton = remoteBusy && !data;
  const showError = deferredQuery.length >= 1 && isError && !data;
  const showEmpty =
    deferredQuery.length >= 1 &&
    !showSkeleton &&
    !showError &&
    !remoteBusy &&
    !localLoading &&
    listData.length === 0;

  let body = null;

  if (showIdle) {
    body = (
      <EmptyState
        title="Search NovaChat"
        subtitle="Find chats, contacts, and messages."
        icon={<Search size={36} color="#16A34A" strokeWidth={2} />}
      />
    );
  } else if (showSkeleton) {
    body = <SearchSkeleton />;
  } else if (showError) {
    body = (
      <ErrorState
        title="Couldn't search"
        subtitle="Check your connection and try again."
        onRetry={refetch}
      />
    );
  } else if (showEmpty) {
    body = (
      <EmptyState
        title="No results"
        subtitle={`Nothing matched “${deferredQuery}”.`}
        icon={<Search size={36} color="#16A34A" strokeWidth={2} />}
      />
    );
  } else {
    body = (
      <FlatList
        data={listData}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          remoteBusy || localLoading ? (
            <View className="items-center py-2">
              <ActivityIndicator size="small" color="#22C55E" />
            </View>
          ) : null
        }
        renderItem={({ item }) => {
          if (item.kind === 'header') {
            return <SectionHeader title={item.title} />;
          }

          if (item.kind === 'chat') {
            const chat = item.chat;
            const subtitle =
              chat.type === 'group'
                ? chat.group?.description || 'Group'
                : chat.lastMessagePreview || 'Chat';
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open chat ${chat.title}`}
                onPress={() => openChat(chat)}
                className="h-[72px] flex-row items-center gap-3 border-b border-black/5 px-4 active:bg-light-surface dark:border-white/5 dark:active:bg-dark-surface"
              >
                <Avatar
                  name={chat.title}
                  color={chat.avatarColor || '#16A34A'}
                  uri={chat.avatarUrl}
                  size={48}
                />
                <View className="min-w-0 flex-1">
                  <Text
                    numberOfLines={1}
                    className="text-[17px] font-semibold tracking-tight text-light-text dark:text-dark-text"
                  >
                    {chat.title}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="mt-0.5 text-[13px] text-light-text-2 dark:text-dark-text-2"
                  >
                    {subtitle}
                  </Text>
                </View>
                {chat.type === 'group' ? (
                  <Users size={18} color={theme.textTertiary} strokeWidth={2} />
                ) : (
                  <MessageSquare size={18} color={theme.textTertiary} strokeWidth={2} />
                )}
              </Pressable>
            );
          }

          if (item.kind === 'contact') {
            const contact = item.contact;
            const user = contact.user || {};
            const name =
              contact.displayName ||
              contact.localName ||
              user.displayName ||
              'NovaChat user';
            const busy = openingContactId === contact.id;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Message ${name}`}
                disabled={busy}
                onPress={() => openContact(contact)}
                className="h-[72px] flex-row items-center gap-3 border-b border-black/5 px-4 active:bg-light-surface dark:border-white/5 dark:active:bg-dark-surface"
              >
                <Avatar
                  name={name}
                  color={user.avatarColor || '#16A34A'}
                  uri={user.avatarUrl}
                  size={48}
                  online={Boolean(user.isOnline)}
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
                    {user.aboutText || 'Contact'}
                  </Text>
                </View>
                {busy ? (
                  <ActivityIndicator size="small" color="#22C55E" />
                ) : (
                  <Users size={18} color={theme.textTertiary} strokeWidth={2} />
                )}
              </Pressable>
            );
          }

          const message = item.message;
          const chatTitle = chatTitleById[message.chatId] || 'Chat';
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open message in ${chatTitle}`}
              onPress={() => openMessage(message)}
              className="border-b border-black/5 px-4 py-3 active:bg-light-surface dark:border-white/5 dark:active:bg-dark-surface"
            >
              <Text
                numberOfLines={1}
                className="mb-1 text-[12px] font-medium text-nova-green-dark"
              >
                {chatTitle}
              </Text>
              <Text
                numberOfLines={2}
                className="text-[15px] leading-5 text-light-text dark:text-dark-text"
              >
                {message.text}
              </Text>
            </Pressable>
          );
        }}
      />
    );
  }

  return (
    <View
      className="flex-1 bg-light-bg dark:bg-dark-bg"
      style={{ paddingTop: insets.top }}
    >
      <View className="flex-row items-center gap-1 px-2 pb-3 pt-1">
        <Pressable
          accessibilityLabel="Close search"
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          className="h-11 w-11 items-center justify-center"
        >
          <ArrowLeft size={22} color={theme.text} strokeWidth={2} />
        </Pressable>
        <View className="min-w-0 flex-1 pr-2">
          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder="Search chats, contacts, messages"
            autoFocus
          />
        </View>
      </View>
      {body}
    </View>
  );
}
