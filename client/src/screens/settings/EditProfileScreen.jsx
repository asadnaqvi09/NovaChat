import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { ArrowLeft, Camera, User } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import ErrorState from '../../components/ui/ErrorState';
import { AVATAR_COLORS } from '../../constants/countries';
import {
  useGetMeQuery,
  useUpdateMeMutation,
  useCreateAvatarUploadUrlMutation,
  useConfirmAvatarMutation,
} from '../../store/api/usersApi';
import { useAppDispatch } from '../../store/hooks';
import { setUser } from '../../store/slices/authSlice';
import secureStorage from '../../services/storage/secureStorage';
import {
  pickAndCompressAvatar,
  uploadAvatarToCloudinary,
} from '../../services/media/avatarUpload';
import { isValidDisplayName } from '../../utils/validators';

export default function EditProfileScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { data, isLoading, isError, refetch, isFetching } = useGetMeQuery();
  const [updateMe, { isLoading: isSaving }] = useUpdateMeMutation();
  const [createAvatarUploadUrl] = useCreateAvatarUploadUrlMutation();
  const [confirmAvatar] = useConfirmAvatarMutation();

  const user = data?.user;
  const [displayName, setDisplayName] = useState('');
  const [aboutText, setAboutText] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[3]);
  const [localPreviewUri, setLocalPreviewUri] = useState(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName || '');
    setAboutText(user.aboutText || '');
    setAvatarColor(user.avatarColor || AVATAR_COLORS[3]);
  }, [user]);

  const canSave = useMemo(() => isValidDisplayName(displayName), [displayName]);
  const avatarUri = localPreviewUri || user?.avatarUrl;

  async function syncLocalUser(nextUser) {
    await secureStorage.updateStoredUser(nextUser);
    dispatch(setUser(nextUser));
  }

  async function handlePickAvatar() {
    try {
      const file = await pickAndCompressAvatar();
      if (!file) return;

      setLocalPreviewUri(file.uri);
      setIsUploadingAvatar(true);

      const { upload } = await createAvatarUploadUrl().unwrap();
      const uploaded = await uploadAvatarToCloudinary(file, upload);
      const result = await confirmAvatar({
        publicId: uploaded.publicId,
        secureUrl: uploaded.secureUrl,
      }).unwrap();

      await syncLocalUser(result.user);
      setLocalPreviewUri(null);
      Toast.show({ type: 'success', text1: 'Photo updated' });
    } catch (error) {
      setLocalPreviewUri(null);
      Toast.show({
        type: 'error',
        text1: 'Could not update photo',
        text2:
          error?.code === 'CLOUDINARY_NOT_CONFIGURED'
            ? 'Cloudinary is not configured on the server.'
            : error?.message || 'Try again.',
      });
    } finally {
      setIsUploadingAvatar(false);
    }
  }

  async function handleSave() {
    if (!canSave) return;
    try {
      const result = await updateMe({
        displayName: displayName.trim(),
        aboutText: aboutText.trim(),
        avatarColor,
      }).unwrap();
      await syncLocalUser(result.user);
      Toast.show({ type: 'success', text1: 'Profile saved' });
      navigation.goBack();
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not save',
        text2: error?.message || 'Please try again.',
      });
    }
  }

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-light-bg dark:bg-dark-bg">
        <ActivityIndicator size="large" color="#22C55E" />
      </View>
    );
  }

  if (isError) {
    return (
      <View className="flex-1 bg-light-bg dark:bg-dark-bg" style={{ paddingTop: insets.top }}>
        <ErrorState onRetry={refetch} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-light-bg dark:bg-dark-bg"
      style={{ paddingTop: insets.top }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View className="h-14 flex-row items-center border-b border-black/5 px-2 dark:border-white/5">
        <Pressable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          className="h-11 w-11 items-center justify-center"
        >
          <ArrowLeft size={22} color="#22C55E" strokeWidth={2.5} />
        </Pressable>
        <Text className="flex-1 text-center text-[17px] font-semibold text-light-text dark:text-dark-text">
          Edit profile
        </Text>
        <View className="w-11" />
      </View>

      <ScrollView
        contentContainerClassName="grow px-6 pt-6"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="relative mb-6 self-center">
          <View
            className="h-[104px] w-[104px] items-center justify-center overflow-hidden rounded-full"
            style={{ backgroundColor: avatarColor }}
          >
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} className="h-full w-full" />
            ) : (
              <User size={44} color="#fff" strokeWidth={1.5} />
            )}
          </View>
          <Pressable
            accessibilityLabel="Change photo"
            onPress={handlePickAvatar}
            disabled={isUploadingAvatar || isFetching}
            className="absolute bottom-0.5 right-0.5 h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-nova-green-dark"
          >
            {isUploadingAvatar ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Camera size={14} color="#fff" strokeWidth={2.5} />
            )}
          </Pressable>
        </View>

        <View className="mb-7 flex-row justify-center gap-2.5">
          {AVATAR_COLORS.map((c) => {
            const selected = c === avatarColor;
            return (
              <Pressable
                key={c}
                onPress={() => setAvatarColor(c)}
                className={`h-8 w-8 rounded-full ${selected ? 'scale-110 border-[2.5px] border-white' : ''}`}
                style={{ backgroundColor: c }}
              />
            );
          })}
        </View>

        <Input
          label="Display Name"
          value={displayName}
          onChangeText={(v) => setDisplayName(v.slice(0, 25))}
          placeholder="Your name"
          maxLength={25}
        />
        <Text className="mb-2 mt-1.5 text-right text-xs text-light-text-3 dark:text-dark-text-3">
          {displayName.trim().length} / 25
        </Text>

        <Input
          label="Bio"
          value={aboutText}
          onChangeText={(v) => setAboutText(v.slice(0, 140))}
          placeholder="Something about you…"
          multiline
          maxLength={140}
          className="mb-8 mt-2"
        />

        <View className="mt-auto">
          <Button
            label="Save"
            onPress={handleSave}
            disabled={!canSave || isUploadingAvatar}
            loading={isSaving}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
