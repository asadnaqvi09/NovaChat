import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { ArrowLeft, Image as ImageIcon } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCreateStatusMutation } from '../../store/api/statusApi';
import {
  useCreateMediaUploadUrlMutation,
  useConfirmMediaMutation,
} from '../../store/api/mediaApi';
import { pickChatImage } from '../../utils/permissions';
import { compressChatImage } from '../../services/media/imageCompressor';
import { uploadToCloudinary } from '../../services/media/mediaUploader';

const BG_COLORS = ['#16A34A', '#0B0D10', '#3B82F6', '#F97316', '#EF4444', '#7C3AED'];

export default function StatusCreateScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [createStatus, { isLoading }] = useCreateStatusMutation();
  const [createMediaUploadUrl] = useCreateMediaUploadUrlMutation();
  const [confirmMedia] = useConfirmMediaMutation();

  const [text, setText] = useState('');
  const [bg, setBg] = useState(BG_COLORS[0]);
  const [imageBusy, setImageBusy] = useState(false);

  const canPost = useMemo(() => text.trim().length > 0, [text]);
  const busy = isLoading || imageBusy;

  async function handlePostText() {
    const value = text.trim();
    if (!value || busy) return;
    try {
      await createStatus({
        type: 'text',
        text: value,
        backgroundColor: bg,
        privacy: 'contacts',
      }).unwrap();
      Toast.show({ type: 'success', text1: 'Status posted' });
      navigation.goBack();
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not post status',
        text2: error?.message || 'Try again.',
      });
    }
  }

  async function handlePickImage() {
    if (busy) return;
    setImageBusy(true);
    try {
      const picked = await pickChatImage();
      if (!picked?.uri) return;

      const compressed = await compressChatImage(picked.uri);
      const uploadMeta = await createMediaUploadUrl({ type: 'image' }).unwrap();
      const upload = uploadMeta.upload || uploadMeta;

      const cloud = await uploadToCloudinary(
        {
          uri: compressed.uri,
          mimeType: compressed.mimeType,
          fileName: compressed.fileName,
        },
        upload,
      );

      const confirmed = await confirmMedia({
        type: 'image',
        publicId: cloud.publicId || upload.publicId,
        secureUrl: cloud.secureUrl,
        mimeType: 'image/jpeg',
        bytes: cloud.bytes || undefined,
        width: cloud.width || compressed.width || undefined,
        height: cloud.height || compressed.height || undefined,
      }).unwrap();

      const mediaId = confirmed.media?.id || confirmed.id;
      await createStatus({
        type: 'image',
        mediaAttachmentId: mediaId,
        text: text.trim() || undefined,
        privacy: 'contacts',
      }).unwrap();

      Toast.show({ type: 'success', text1: 'Photo status posted' });
      navigation.goBack();
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not post photo',
        text2: error?.message || 'Try again.',
      });
    } finally {
      setImageBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      className="flex-1"
      style={{ backgroundColor: bg, paddingTop: insets.top }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View className="h-[56px] flex-row items-center px-2">
        <Pressable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          className="h-11 w-11 items-center justify-center"
        >
          <ArrowLeft size={22} color="#FFFFFF" strokeWidth={2} />
        </Pressable>
        <Text className="flex-1 text-center text-[17px] font-semibold text-white">
          New status
        </Text>
        <View className="h-11 w-11" />
      </View>

      <View className="flex-1 items-center justify-center px-8">
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Type a status"
          placeholderTextColor="rgba(255,255,255,0.55)"
          multiline
          maxLength={700}
          textAlign="center"
          className="w-full text-center text-[28px] font-bold leading-9 text-white"
          style={{ minHeight: 120 }}
        />
      </View>

      <View className="px-5">
        <View className="mb-4 flex-row flex-wrap justify-center gap-3">
          {BG_COLORS.map((color) => (
            <Pressable
              key={color}
              onPress={() => setBg(color)}
              className={`h-9 w-9 rounded-full ${
                bg === color ? 'border-2 border-white' : 'border border-white/30'
              }`}
              style={{ backgroundColor: color }}
            />
          ))}
        </View>

        <View className="mb-3 flex-row items-center gap-3">
          <Pressable
            onPress={handlePickImage}
            disabled={busy}
            className="h-14 w-14 items-center justify-center rounded-2xl bg-white/15"
          >
            {imageBusy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <ImageIcon size={22} color="#FFFFFF" strokeWidth={2} />
            )}
          </Pressable>
          <Pressable
            onPress={handlePostText}
            disabled={!canPost || busy}
            className={`h-14 flex-1 items-center justify-center rounded-2xl ${
              !canPost || busy ? 'bg-white/40' : 'bg-white'
            }`}
          >
            {isLoading ? (
              <ActivityIndicator color="#16A34A" />
            ) : (
              <Text className="text-[16px] font-semibold text-nova-green-dark">
                Post status
              </Text>
            )}
          </Pressable>
        </View>
        <Text
          className="text-center text-[12px] text-white/70"
          style={{ paddingBottom: Math.max(insets.bottom, 8) }}
        >
          Visible to your contacts · expires in 24 hours
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}
