import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  Modal,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import {
  ArrowLeft,
  UserPlus,
  Users,
  RefreshCw,
  ChevronRight,
  MessageSquare,
  X,
} from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ExpoContacts from 'expo-contacts';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import {
  useListContactsQuery,
  useCreateContactMutation,
  useSyncContactsMutation,
} from '../../store/api/contactsApi';
import { useCreateDirectChatMutation } from '../../store/api/chatsApi';
import { useTheme } from '../../app/providers/ThemeProvider';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';
import { DEFAULT_COUNTRIES } from '../../constants/countries';
import { normalizePhoneInput, formatNationalInput } from '../../utils/formatPhone';
import { isValidPhoneDigits } from '../../utils/validators';
import { hashPhoneList } from '../../utils/hashPhone';

function ContactRow({ contact, onPress, theme }) {
  const user = contact.user || {};
  const name = contact.displayName || contact.localName || user.displayName || 'NovaChat user';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Message ${name}`}
      onPress={() => onPress(contact)}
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
          {user.aboutText || 'Hey there! I am using NovaChat.'}
        </Text>
      </View>
      <MessageSquare size={18} color={theme.textTertiary} strokeWidth={2} />
    </Pressable>
  );
}

function ContactSkeletonList() {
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

export default function ContactPickerScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors: theme } = useTheme();
  const { data, isLoading, isError, refetch, isFetching } = useListContactsQuery();
  const [createContact, { isLoading: isAdding }] = useCreateContactMutation();
  const [syncContacts, { isLoading: isSyncing }] = useSyncContactsMutation();
  const [createDirectChat, { isLoading: isOpeningChat }] = useCreateDirectChatMutation();

  const [addOpen, setAddOpen] = useState(false);
  const [country, setCountry] = useState(DEFAULT_COUNTRIES[0]);
  const [countrySheetOpen, setCountrySheetOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [localName, setLocalName] = useState('');

  const contacts = data?.contacts || [];
  const canAdd = useMemo(() => isValidPhoneDigits(phone), [phone]);

  async function handleSelectContact(contact) {
    const rawPeerId = contact.user?.id || contact.contactUserId;
    const peerUserId =
      typeof rawPeerId === 'string'
        ? rawPeerId
        : rawPeerId?._id
          ? String(rawPeerId._id)
          : rawPeerId?.id
            ? String(rawPeerId.id)
            : null;

    if (!peerUserId || !/^[a-fA-F0-9]{24}$/.test(peerUserId)) {
      Toast.show({
        type: 'error',
        text1: 'Contact unavailable',
        text2: 'This contact is not linked to a NovaChat user.',
      });
      return;
    }

    if (isOpeningChat) return;

    try {
      const result = await createDirectChat({
        type: 'direct',
        userId: peerUserId,
      }).unwrap();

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
    }
  }

  async function handleAddContact() {
    const e164 = normalizePhoneInput(phone, country.dial.replace('+', ''), country.code);
    if (!e164) {
      Toast.show({
        type: 'error',
        text1: 'Invalid number',
        text2: 'Check the phone number and try again.',
      });
      return;
    }

    try {
      const result = await createContact({
        phone: e164,
        localName: localName.trim() || undefined,
        defaultCountry: country.code,
      }).unwrap();

      Toast.show({
        type: 'success',
        text1: result.created ? 'Contact added' : 'Contact updated',
        text2: result.contact?.displayName || 'Ready to chat soon',
      });
      setAddOpen(false);
      setPhone('');
      setLocalName('');
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not add contact',
        text2: error?.message || 'Try again.',
      });
    }
  }

  async function handleSyncDeviceContacts() {
    try {
      const permission = await ExpoContacts.requestPermissionsAsync();
      if (!permission.granted) {
        Toast.show({
          type: 'error',
          text1: 'Permission needed',
          text2: 'Allow contacts access to find friends on NovaChat.',
        });
        return;
      }

      const { data: deviceContacts } = await ExpoContacts.getContactsAsync({
        fields: [ExpoContacts.Fields.PhoneNumbers],
      });

      const e164List = [];
      for (const entry of deviceContacts || []) {
        for (const phoneEntry of entry.phoneNumbers || []) {
          const digits = String(phoneEntry.number || '').trim();
          if (!digits) continue;
          const parsed = digits.startsWith('+')
            ? parsePhoneNumberFromString(digits)
            : parsePhoneNumberFromString(digits, country.code);
          if (parsed?.isValid()) {
            e164List.push(parsed.format('E.164'));
          }
        }
      }

      if (e164List.length === 0) {
        Toast.show({
          type: 'info',
          text1: 'No phone numbers found',
          text2: 'Add a contact manually instead.',
        });
        return;
      }

      const hashedNumbers = await hashPhoneList(e164List);
      const result = await syncContacts({ hashedNumbers }).unwrap();

      Toast.show({
        type: 'success',
        text1: 'Contacts synced',
        text2: `${result.matchedCount} match${result.matchedCount === 1 ? '' : 'es'} on NovaChat`,
      });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Sync failed',
        text2: error?.message || 'Try again.',
      });
    }
  }

  let body = null;
  if (isLoading) {
    body = <ContactSkeletonList />;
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
        subtitle="Add someone by phone, or sync your address book to find friends on NovaChat."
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
        renderItem={({ item }) => (
          <ContactRow contact={item} onPress={handleSelectContact} theme={theme} />
        )}
        contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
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
            New chat
          </Text>
          <Text className="text-[12px] text-light-text-2 dark:text-dark-text-2">
            {contacts.length} contact{contacts.length === 1 ? '' : 's'}
          </Text>
        </View>
        <Pressable
          accessibilityLabel="Sync contacts"
          onPress={handleSyncDeviceContacts}
          disabled={isSyncing}
          className="h-11 w-11 items-center justify-center"
        >
          {isSyncing ? (
            <ActivityIndicator color="#22C55E" />
          ) : (
            <RefreshCw size={20} color="#22C55E" strokeWidth={2} />
          )}
        </Pressable>
        <Pressable
          accessibilityLabel="Add contact"
          onPress={() => setAddOpen(true)}
          className="h-11 w-11 items-center justify-center"
        >
          <UserPlus size={22} color="#22C55E" strokeWidth={2} />
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New group"
        onPress={() => navigation.navigate('GroupCreate')}
        className="mx-4 mb-2 h-[56px] flex-row items-center gap-3 rounded-2xl bg-light-surface px-4 active:opacity-80 dark:bg-dark-surface"
      >
        <View className="h-11 w-11 items-center justify-center rounded-full bg-nova-green/15">
          <Users size={22} color="#16A34A" strokeWidth={2} />
        </View>
        <Text className="flex-1 text-[16px] font-semibold text-nova-green-dark">
          New group
        </Text>
        <ChevronRight size={18} color={theme.textTertiary} strokeWidth={2} />
      </Pressable>

      {body}

      <Modal visible={addOpen} animationType="slide" onRequestClose={() => setAddOpen(false)}>
        <KeyboardAvoidingView
          className="flex-1 bg-light-bg dark:bg-dark-bg"
          style={{ paddingTop: insets.top }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View className="h-[60px] flex-row items-center justify-between px-2">
            <Pressable
              accessibilityLabel="Close"
              onPress={() => setAddOpen(false)}
              className="h-11 w-11 items-center justify-center"
            >
              <X size={22} color={theme.text} strokeWidth={2} />
            </Pressable>
            <Text className="text-lg font-bold text-light-text dark:text-dark-text">
              Add contact
            </Text>
            <View className="h-11 w-11" />
          </View>

          <ScrollView
            contentContainerClassName="px-6 pt-2"
            contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
            keyboardShouldPersistTaps="handled"
          >
            <Text className="mb-6 text-[15px] leading-6 text-light-text-2 dark:text-dark-text-2">
              Enter a phone number already on NovaChat. We never store your raw address book
              numbers on sync — only hashed matches.
            </Text>

            <Text className="mb-2 text-[13px] font-medium uppercase tracking-wide text-light-text-3 dark:text-dark-text-3">
              Country
            </Text>
            <Pressable
              onPress={() => setCountrySheetOpen(true)}
              className="mb-4 h-14 flex-row items-center gap-3 rounded-cta border-[1.5px] border-black/10 bg-light-surface px-4 dark:border-white/10 dark:bg-dark-surface"
            >
              <Text className="text-[22px]">{country.flag}</Text>
              <Text className="flex-1 text-[15px] font-medium text-light-text dark:text-dark-text">
                {country.name}
              </Text>
              <Text className="text-light-text-2 dark:text-dark-text-2">{country.dial}</Text>
              <ChevronRight size={18} color={theme.textTertiary} strokeWidth={2} />
            </Pressable>

            <Input
              label="Phone"
              value={phone}
              onChangeText={(v) => setPhone(formatNationalInput(v))}
              placeholder="Phone number"
              keyboardType="phone-pad"
              prefix={country.dial}
              className="mb-4"
            />

            <Input
              label="Name on your phone (optional)"
              value={localName}
              onChangeText={setLocalName}
              placeholder="Sarah Chen"
              maxLength={80}
              className="mb-8"
            />

            <Button
              label="Add to contacts"
              onPress={handleAddContact}
              loading={isAdding}
              disabled={!canAdd}
            />
          </ScrollView>

          <Modal
            visible={countrySheetOpen}
            animationType="slide"
            transparent
            onRequestClose={() => setCountrySheetOpen(false)}
          >
            <Pressable
              className="flex-1 justify-end bg-black/40"
              onPress={() => setCountrySheetOpen(false)}
            >
              <Pressable
                className="max-h-[70%] rounded-t-3xl bg-light-bg dark:bg-dark-bg"
                onPress={(e) => e.stopPropagation()}
              >
                <View className="items-center py-3">
                  <View className="h-1 w-10 rounded-full bg-black/15 dark:bg-white/15" />
                </View>
                <FlatList
                  data={DEFAULT_COUNTRIES}
                  keyExtractor={(item) => item.code}
                  renderItem={({ item }) => (
                    <Pressable
                      onPress={() => {
                        setCountry(item);
                        setCountrySheetOpen(false);
                      }}
                      className="h-14 flex-row items-center gap-3 px-5 active:bg-light-surface dark:active:bg-dark-surface"
                    >
                      <Text className="text-[22px]">{item.flag}</Text>
                      <Text className="flex-1 text-[15px] font-medium text-light-text dark:text-dark-text">
                        {item.name}
                      </Text>
                      <Text className="text-light-text-2 dark:text-dark-text-2">{item.dial}</Text>
                    </Pressable>
                  )}
                />
              </Pressable>
            </Pressable>
          </Modal>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
