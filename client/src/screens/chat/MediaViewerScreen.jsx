import React, { useMemo, useState } from 'react';
import {
  View,
  Image,
  Pressable,
  Text,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { ArrowLeft, Download } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import {
  saveErrorToast,
  saveMediaToDevice,
} from '../../services/media/mediaSave';

export default function MediaViewerScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const uri = route.params?.uri;
  const title = route.params?.title || 'Photo';
  const mediaKind = route.params?.mediaKind === 'audio' ? 'audio' : 'photo';
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const imageStyle = useMemo(
    () => ({
      width,
      height: height * 0.72,
    }),
    [width, height]
  );

  async function handleSave() {
    if (!uri || saving) return;

    setSaving(true);
    try {
      await saveMediaToDevice({ uri, mediaKind });
      Toast.show({
        type: 'success',
        text1: mediaKind === 'audio' ? 'Voice note saved' : 'Photo saved',
        text2: 'Saved to your device library.',
      });
    } catch (error) {
      Toast.show(saveErrorToast(error, mediaKind));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View className="flex-1 bg-black" style={{ paddingTop: insets.top }}>
      <View className="h-[56px] flex-row items-center justify-between px-2">
        <Pressable
          accessibilityLabel="Close media"
          onPress={() => navigation.goBack()}
          className="h-11 w-11 items-center justify-center"
        >
          <ArrowLeft size={22} color="#FFFFFF" strokeWidth={2} />
        </Pressable>
        <Text
          numberOfLines={1}
          className="flex-1 px-2 text-center text-[15px] font-medium text-white"
        >
          {title}
        </Text>
        <Pressable
          accessibilityLabel="Save media"
          disabled={!uri || failed || saving}
          onPress={handleSave}
          className={`h-11 w-11 items-center justify-center ${
            !uri || failed || saving ? 'opacity-40' : 'opacity-100'
          }`}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Download size={20} color="#FFFFFF" strokeWidth={2} />
          )}
        </Pressable>
      </View>

      <View className="flex-1 items-center justify-center">
        {!uri || failed ? (
          <Text className="px-8 text-center text-sm text-white/70">
            Couldn&apos;t load this photo.
          </Text>
        ) : (
          <Image
            source={{ uri }}
            style={imageStyle}
            resizeMode="contain"
            onError={() => setFailed(true)}
          />
        )}
      </View>
    </View>
  );
}
