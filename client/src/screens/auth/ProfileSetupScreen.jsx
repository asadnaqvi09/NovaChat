import React, { useMemo, useState } from 'react';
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
import { User, Camera } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { AVATAR_COLORS } from '../../constants/countries';
import { useCompleteOnboardingProfileMutation } from '../../store/api/authApi';
import {
  useCreateAvatarUploadUrlMutation,
  useConfirmAvatarMutation,
} from '../../store/api/usersApi';
import { useAppDispatch } from '../../store/hooks';
import { setNeedsProfileSetup, setUser } from '../../store/slices/authSlice';
import secureStorage from '../../services/storage/secureStorage';
import {
  pickAndCompressAvatar,
  uploadAvatarToCloudinary,
} from '../../services/media/avatarUpload';
import { isValidDisplayName } from '../../utils/validators';
import { useResponsiveLayout } from '../../utils/responsive';

export default function ProfileSetupScreen() {
  const insets = useSafeAreaInsets();
  const { pagePadding, isNarrow } = useResponsiveLayout();
  const dispatch = useAppDispatch();
  const avatarSize = isNarrow ? 88 : 104;
  const swatchSize = isNarrow ? 28 : 32;

  const [displayName, setDisplayName] = useState('');
  const [aboutText, setAboutText] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[3]);
  const [previewUri, setPreviewUri] = useState(null);
  const [pendingAvatar, setPendingAvatar] = useState(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const [completeProfile, { isLoading }] = useCompleteOnboardingProfileMutation();
  const [createAvatarUploadUrl] = useCreateAvatarUploadUrlMutation();
  const [confirmAvatar] = useConfirmAvatarMutation();

  const canSubmit = useMemo(() => isValidDisplayName(displayName), [displayName]);

  async function handlePickAvatar() {
    try {
      const file = await pickAndCompressAvatar();
      if (!file) return;
      setPreviewUri(file.uri);
      setPendingAvatar(file);
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not open photos',
        text2: error?.message || 'Check permissions and try again.',
      });
    }
  }

  async function uploadPendingAvatarIfNeeded() {
    if (!pendingAvatar) return null;
    setIsUploadingAvatar(true);
    try {
      const { upload } = await createAvatarUploadUrl().unwrap();
      const uploaded = await uploadAvatarToCloudinary(pendingAvatar, upload);
      const result = await confirmAvatar({
        publicId: uploaded.publicId,
        secureUrl: uploaded.secureUrl,
      }).unwrap();
      return result.user;
    } catch (error) {
      Toast.show({
        type: 'info',
        text1: 'Photo skipped',
        text2:
          error?.code === 'CLOUDINARY_NOT_CONFIGURED'
            ? 'You can add a photo later from Settings.'
            : error?.message || 'Profile was saved without a photo.',
      });
      return null;
    } finally {
      setIsUploadingAvatar(false);
    }
  }

  async function handleGetStarted() {
    if (!canSubmit) return;

    try {
      const data = await completeProfile({
        displayName: displayName.trim(),
        aboutText: aboutText.trim(),
        avatarColor,
      }).unwrap();

      let user = data.user;
      const withAvatar = await uploadPendingAvatarIfNeeded();
      if (withAvatar) user = withAvatar;

      await secureStorage.updateStoredUser(user);
      dispatch(setUser(user));
      dispatch(setNeedsProfileSetup(false));
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not save profile',
        text2: error?.message || 'Please try again.',
      });
    }
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-light-bg dark:bg-dark-bg"
      style={{ paddingTop: insets.top }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: pagePadding,
          paddingTop: 24,
          paddingBottom: insets.bottom + 24,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Text
          className="mb-2.5 text-center font-extrabold tracking-tight text-light-text dark:text-dark-text"
          style={{ fontSize: isNarrow ? 22 : 26 }}
        >
          Set up your profile
        </Text>
        <Text className="mb-8 text-center text-sm leading-5 text-light-text-2 dark:text-dark-text-2">
          This is how you'll appear to others on NovaChat
        </Text>

        <View className="relative mb-6 self-center">
          <View
            className="items-center justify-center overflow-hidden rounded-full"
            style={{
              backgroundColor: avatarColor,
              width: avatarSize,
              height: avatarSize,
            }}
          >
            {previewUri ? (
              <Image source={{ uri: previewUri }} className="h-full w-full" />
            ) : (
              <User size={isNarrow ? 36 : 44} color="#fff" strokeWidth={1.5} />
            )}
          </View>
          <Pressable
            accessibilityLabel="Add photo"
            onPress={handlePickAvatar}
            disabled={isUploadingAvatar}
            className="absolute bottom-0.5 right-0.5 h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-nova-green-dark"
          >
            {isUploadingAvatar ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Camera size={14} color="#fff" strokeWidth={2.5} />
            )}
          </Pressable>
        </View>

        <View className="mb-7 flex-row flex-wrap justify-center gap-2.5">
          {AVATAR_COLORS.map((c) => {
            const selected = c === avatarColor;
            return (
              <Pressable
                key={c}
                onPress={() => setAvatarColor(c)}
                className={`rounded-full ${selected ? 'scale-110 border-[2.5px] border-white' : ''}`}
                style={{
                  backgroundColor: c,
                  width: swatchSize,
                  height: swatchSize,
                }}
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
          autoFocus
        />
        <Text className="mb-2 mt-1.5 text-right text-xs text-light-text-3 dark:text-dark-text-3">
          {displayName.trim().length} / 25
        </Text>

        <Input
          label="Bio (optional)"
          value={aboutText}
          onChangeText={(v) => setAboutText(v.slice(0, 140))}
          placeholder="Something about you…"
          multiline
          maxLength={140}
          className="mb-8 mt-2"
        />

        <View className="mt-auto">
          <Button
            label="Get Started"
            onPress={handleGetStarted}
            disabled={!canSubmit || isUploadingAvatar}
            loading={isLoading || isUploadingAvatar}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
