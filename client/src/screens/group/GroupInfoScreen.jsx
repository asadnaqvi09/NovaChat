import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  FlatList,
  Switch,
  Modal,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  ArrowLeft,
  UserPlus,
  Link2,
  LogOut,
  Shield,
  ShieldOff,
  Bell,
  BellOff,
  Check,
  Users,
} from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useGetGroupQuery,
  usePatchGroupMutation,
  useAddGroupMembersMutation,
  useRemoveGroupMemberMutation,
  useLeaveGroupMutation,
  usePromoteGroupMemberMutation,
  useDemoteGroupMemberMutation,
  useCreateGroupInviteLinkMutation,
} from '../../store/api/groupsApi';
import {
  useMuteChatMutation,
  useUnmuteChatMutation,
} from '../../store/api/chatsApi';
import { useListContactsQuery } from '../../store/api/contactsApi';
import { useAppSelector } from '../../store/hooks';
import { useTheme } from '../../app/providers/ThemeProvider';
import {
  subscribeGroupMemberRemoved,
} from '../../services/socket/socketManager';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';

function MemberRow({
  member,
  myRole,
  myUserId,
  theme,
  onPromote,
  onDemote,
  onRemove,
}) {
  const user = member.user || {};
  const name = user.displayName || 'NovaChat user';
  const isMe = String(member.userId) === String(myUserId);
  const isAdmin = member.role === 'admin';

  return (
    <Pressable
      onLongPress={() => {
        if (myRole !== 'admin' || isMe) return;
        const actions = [];
        if (!isAdmin) {
          actions.push({ text: 'Make admin', onPress: () => onPromote(member.userId) });
        } else {
          actions.push({ text: 'Dismiss as admin', onPress: () => onDemote(member.userId) });
        }
        actions.push({
          text: 'Remove',
          style: 'destructive',
          onPress: () => onRemove(member.userId, name),
        });
        actions.push({ text: 'Cancel', style: 'cancel' });
        Alert.alert(name, undefined, actions);
      }}
      className="h-[64px] flex-row items-center gap-3 px-4 active:bg-light-surface dark:active:bg-dark-surface"
    >
      <Avatar
        name={name}
        color={user.avatarColor || '#16A34A'}
        uri={user.avatarUrl}
        size={44}
        online={Boolean(user.isOnline)}
      />
      <View className="min-w-0 flex-1">
        <Text
          numberOfLines={1}
          className="text-[16px] font-semibold text-light-text dark:text-dark-text"
        >
          {isMe ? `${name} (You)` : name}
        </Text>
        {isAdmin ? (
          <View className="mt-1 self-start rounded-md bg-nova-green/15 px-2 py-0.5">
            <Text className="text-[11px] font-semibold text-nova-green-dark">Admin</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function SkeletonBody() {
  return (
    <View className="items-center px-6 pt-8">
      <View className="h-[104px] w-[104px] rounded-full bg-light-surface2 dark:bg-dark-surface2" />
      <View className="mt-4 h-6 w-40 rounded bg-light-surface2 dark:bg-dark-surface2" />
      <View className="mt-2 h-4 w-28 rounded bg-light-surface2 dark:bg-dark-surface2" />
    </View>
  );
}

export default function GroupInfoScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { colors: theme } = useTheme();
  const chatId = route.params?.chatId;
  const myUserId = useAppSelector((s) => s.auth.user?.id);

  const { data, isLoading, isError, refetch } = useGetGroupQuery(chatId, {
    skip: !chatId,
  });
  const { data: contactsData } = useListContactsQuery();
  const [patchGroup] = usePatchGroupMutation();
  const [addMembers, { isLoading: isAdding }] = useAddGroupMembersMutation();
  const [removeMember] = useRemoveGroupMemberMutation();
  const [leaveGroup, { isLoading: isLeaving }] = useLeaveGroupMutation();
  const [promoteMember] = usePromoteGroupMemberMutation();
  const [demoteMember] = useDemoteGroupMemberMutation();
  const [createInviteLink, { isLoading: isInviteLoading }] = useCreateGroupInviteLinkMutation();
  const [muteChat] = useMuteChatMutation();
  const [unmuteChat] = useUnmuteChatMutation();

  const [addOpen, setAddOpen] = useState(false);
  const [selectedAddIds, setSelectedAddIds] = useState([]);
  const [inviteCode, setInviteCode] = useState(null);

  useEffect(() => {
    if (!chatId || !myUserId) return undefined;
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
  }, [chatId, myUserId, navigation]);

  const group = data?.chat?.group;
  const members = data?.members || [];
  const myRole = data?.myRole;
  const isAdmin = myRole === 'admin';
  const memberCount = data?.memberCount || members.length;
  const membership = data?.chat?.membership;
  const isMuted = Boolean(membership?.isMuted);

  const memberIdSet = useMemo(
    () => new Set(members.map((m) => String(m.userId))),
    [members],
  );

  const addableContacts = useMemo(() => {
    return (contactsData?.contacts || []).filter((c) => {
      const id = c.contactUserId || c.user?.id;
      return id && !memberIdSet.has(String(id));
    });
  }, [contactsData?.contacts, memberIdSet]);

  async function handleToggle(field, value) {
    try {
      await patchGroup({ chatId, [field]: value }).unwrap();
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not update setting',
        text2: error?.message || 'Try again.',
      });
    }
  }

  async function handleMuteToggle() {
    try {
      if (isMuted) {
        await unmuteChat(chatId).unwrap();
        Toast.show({ type: 'success', text1: 'Notifications on' });
      } else {
        await muteChat({ chatId, durationHours: 8 }).unwrap();
        Toast.show({ type: 'success', text1: 'Muted for 8 hours' });
      }
      refetch();
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not update mute',
        text2: error?.message || 'Try again.',
      });
    }
  }

  async function handleInvite() {
    try {
      const result = await createInviteLink(chatId).unwrap();
      const code = result?.inviteLink?.code;
      if (!code) throw new Error('No invite code');
      setInviteCode(code);
      await Clipboard.setStringAsync(code);
      Toast.show({
        type: 'success',
        text1: 'Invite code copied',
        text2: code,
      });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not create invite',
        text2: error?.message || 'Try again.',
      });
    }
  }

  async function handleLeave() {
    Alert.alert('Leave group?', 'You will no longer receive messages from this group.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          try {
            await leaveGroup(chatId).unwrap();
            navigation.navigate('HomeTabs');
          } catch (error) {
            Toast.show({
              type: 'error',
              text1: 'Could not leave',
              text2: error?.message || 'Try again.',
            });
          }
        },
      },
    ]);
  }

  async function handleAddMembers() {
    if (!selectedAddIds.length) return;
    try {
      await addMembers({ chatId, userIds: selectedAddIds }).unwrap();
      setAddOpen(false);
      setSelectedAddIds([]);
      Toast.show({ type: 'success', text1: 'Members added' });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not add members',
        text2: error?.message || 'Try again.',
      });
    }
  }

  async function handlePromote(userId) {
    try {
      await promoteMember({ chatId, userId }).unwrap();
      Toast.show({ type: 'success', text1: 'Member promoted' });
    } catch (error) {
      Toast.show({ type: 'error', text1: error?.message || 'Failed' });
    }
  }

  async function handleDemote(userId) {
    try {
      await demoteMember({ chatId, userId }).unwrap();
      Toast.show({ type: 'success', text1: 'Admin dismissed' });
    } catch (error) {
      Toast.show({ type: 'error', text1: error?.message || 'Failed' });
    }
  }

  function handleRemove(userId, name) {
    Alert.alert(`Remove ${name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await removeMember({ chatId, userId }).unwrap();
            Toast.show({ type: 'success', text1: 'Member removed' });
          } catch (error) {
            Toast.show({ type: 'error', text1: error?.message || 'Failed' });
          }
        },
      },
    ]);
  }

  let body = null;
  if (isLoading) {
    body = <SkeletonBody />;
  } else if (isError || !data) {
    body = (
      <ErrorState
        title="Couldn't load group"
        subtitle="Check your connection and try again."
        onRetry={refetch}
      />
    );
  } else {
    body = (
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View className="items-center px-6 pb-6 pt-4">
          <Avatar
            name={data.chat?.title || group?.name || 'Group'}
            color={data.chat?.avatarColor || '#16A34A'}
            uri={data.chat?.avatarUrl || group?.iconUrl}
            size={104}
          />
          <Text className="mt-4 text-center text-[24px] font-bold tracking-tight text-light-text dark:text-dark-text">
            {data.chat?.title || group?.name}
          </Text>
          <Text className="mt-1 text-[14px] text-light-text-2 dark:text-dark-text-2">
            Group · {memberCount} member{memberCount === 1 ? '' : 's'}
          </Text>
          {group?.description ? (
            <Text className="mt-3 text-center text-[15px] leading-5 text-light-text-2 dark:text-dark-text-2">
              {group.description}
            </Text>
          ) : null}
        </View>

        <View className="mx-4 mb-4 overflow-hidden rounded-2xl bg-light-surface dark:bg-dark-surface">
          <Pressable
            onPress={handleMuteToggle}
            className="h-14 flex-row items-center gap-3 border-b border-black/5 px-4 active:opacity-80 dark:border-white/5"
          >
            {isMuted ? (
              <BellOff size={20} color={theme.textSecondary} strokeWidth={2} />
            ) : (
              <Bell size={20} color={theme.textSecondary} strokeWidth={2} />
            )}
            <Text className="flex-1 text-[15px] font-medium text-light-text dark:text-dark-text">
              {isMuted ? 'Unmute notifications' : 'Mute notifications'}
            </Text>
          </Pressable>

          {isAdmin ? (
            <Pressable
              onPress={handleInvite}
              disabled={isInviteLoading}
              className="h-14 flex-row items-center gap-3 border-b border-black/5 px-4 active:opacity-80 dark:border-white/5"
            >
              <Link2 size={20} color="#16A34A" strokeWidth={2} />
              <View className="min-w-0 flex-1">
                <Text className="text-[15px] font-medium text-light-text dark:text-dark-text">
                  Invite link
                </Text>
                {inviteCode ? (
                  <Text numberOfLines={1} className="text-[12px] text-light-text-3 dark:text-dark-text-3">
                    {inviteCode}
                  </Text>
                ) : (
                  <Text className="text-[12px] text-light-text-3 dark:text-dark-text-3">
                    Tap to create & copy
                  </Text>
                )}
              </View>
              {isInviteLoading ? <ActivityIndicator color="#22C55E" /> : null}
            </Pressable>
          ) : null}

          <Pressable
            onPress={handleLeave}
            disabled={isLeaving}
            className="h-14 flex-row items-center gap-3 px-4 active:opacity-80"
          >
            <LogOut size={20} color="#EF4444" strokeWidth={2} />
            <Text className="flex-1 text-[15px] font-medium text-red-500">
              Leave group
            </Text>
          </Pressable>
        </View>

        {isAdmin ? (
          <View className="mx-4 mb-4 overflow-hidden rounded-2xl bg-light-surface dark:bg-dark-surface">
            <View className="h-14 flex-row items-center gap-3 border-b border-black/5 px-4 dark:border-white/5">
              <Shield size={20} color={theme.textSecondary} strokeWidth={2} />
              <Text className="flex-1 text-[15px] font-medium text-light-text dark:text-dark-text">
                Only admins can message
              </Text>
              <Switch
                value={Boolean(group?.adminsOnlyMessaging)}
                onValueChange={(v) => handleToggle('adminsOnlyMessaging', v)}
                trackColor={{ false: '#D1D5DB', true: '#86EFAC' }}
                thumbColor={group?.adminsOnlyMessaging ? '#16A34A' : '#F9FAFB'}
              />
            </View>
            <View className="h-14 flex-row items-center gap-3 px-4">
              <ShieldOff size={20} color={theme.textSecondary} strokeWidth={2} />
              <Text className="flex-1 text-[15px] font-medium text-light-text dark:text-dark-text">
                Only admins can edit info
              </Text>
              <Switch
                value={Boolean(group?.adminsOnlyEditInfo)}
                onValueChange={(v) => handleToggle('adminsOnlyEditInfo', v)}
                trackColor={{ false: '#D1D5DB', true: '#86EFAC' }}
                thumbColor={group?.adminsOnlyEditInfo ? '#16A34A' : '#F9FAFB'}
              />
            </View>
          </View>
        ) : null}

        <View className="mb-2 flex-row items-center justify-between px-4">
          <Text className="text-[13px] font-semibold uppercase tracking-wide text-light-text-3 dark:text-dark-text-3">
            {memberCount} members
          </Text>
          {isAdmin ? (
            <Pressable
              onPress={() => setAddOpen(true)}
              className="flex-row items-center gap-1.5 py-1"
            >
              <UserPlus size={16} color="#16A34A" strokeWidth={2} />
              <Text className="text-[14px] font-semibold text-nova-green">Add</Text>
            </Pressable>
          ) : null}
        </View>

        {members.map((member) => (
          <MemberRow
            key={member.userId}
            member={member}
            myRole={myRole}
            myUserId={myUserId}
            theme={theme}
            onPromote={handlePromote}
            onDemote={handleDemote}
            onRemove={handleRemove}
          />
        ))}
      </ScrollView>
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
        <Text className="flex-1 text-xl font-bold tracking-tight text-light-text dark:text-dark-text">
          Group info
        </Text>
      </View>

      <View className="flex-1">{body}</View>

      <Modal visible={addOpen} animationType="slide" onRequestClose={() => setAddOpen(false)}>
        <View className="flex-1 bg-light-bg dark:bg-dark-bg" style={{ paddingTop: insets.top }}>
          <View className="h-[60px] flex-row items-center px-2">
            <Pressable
              onPress={() => setAddOpen(false)}
              className="h-11 w-11 items-center justify-center"
            >
              <ArrowLeft size={22} color={theme.text} strokeWidth={2} />
            </Pressable>
            <Text className="flex-1 text-lg font-bold text-light-text dark:text-dark-text">
              Add members
            </Text>
          </View>

          {addableContacts.length === 0 ? (
            <EmptyState
              title="No contacts to add"
              subtitle="Everyone in your contacts is already here."
              icon={<Users size={36} color="#16A34A" strokeWidth={2} />}
            />
          ) : (
            <FlatList
              data={addableContacts}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => {
                const peerUserId = item.contactUserId || item.user?.id;
                const name =
                  item.displayName || item.localName || item.user?.displayName || 'User';
                const selected = selectedAddIds.includes(peerUserId);
                return (
                  <Pressable
                    onPress={() => {
                      setSelectedAddIds((prev) =>
                        selected
                          ? prev.filter((id) => id !== peerUserId)
                          : [...prev, peerUserId],
                      );
                    }}
                    className="h-[64px] flex-row items-center gap-3 px-4"
                  >
                    <Avatar
                      name={name}
                      color={item.user?.avatarColor || '#16A34A'}
                      uri={item.user?.avatarUrl}
                      size={44}
                    />
                    <Text className="flex-1 text-[16px] font-semibold text-light-text dark:text-dark-text">
                      {name}
                    </Text>
                    <View
                      className={`h-6 w-6 items-center justify-center rounded-full border-2 ${
                        selected
                          ? 'border-nova-green bg-nova-green'
                          : 'border-black/20 dark:border-white/20'
                      }`}
                    >
                      {selected ? (
                        <Check size={14} color="#FFFFFF" strokeWidth={3} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              }}
              contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
            />
          )}

          <View
            className="border-t border-black/5 px-4 pt-3 dark:border-white/5"
            style={{ paddingBottom: Math.max(insets.bottom, 12) }}
          >
            <Button
              label="Add to group"
              onPress={handleAddMembers}
              loading={isAdding}
              disabled={!selectedAddIds.length || isAdding}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}
