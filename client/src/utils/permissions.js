import * as ImagePicker from 'expo-image-picker';

export async function requestPhotoLibraryPermission() {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    const error = new Error('Photo library permission is required');
    error.code = 'PERMISSION_DENIED';
    throw error;
  }
  return true;
}

export async function pickChatImage() {
  await requestPhotoLibraryPermission();
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    allowsEditing: false,
  });

  if (result.canceled || !result.assets?.[0]?.uri) {
    return null;
  }

  const asset = result.assets[0];
  return {
    uri: asset.uri,
    width: asset.width,
    height: asset.height,
    mimeType: asset.mimeType || 'image/jpeg',
    fileName: asset.fileName || `chat_image_${Date.now()}.jpg`,
  };
}

export default {
  requestPhotoLibraryPermission,
  pickChatImage,
};
