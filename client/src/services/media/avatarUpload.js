import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';

export async function pickAndCompressAvatar() {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    const error = new Error('Photo library permission is required');
    error.code = 'PERMISSION_DENIED';
    throw error;
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.9,
  });

  if (result.canceled || !result.assets?.[0]?.uri) {
    return null;
  }

  const asset = result.assets[0];
  const manipulated = await ImageManipulator.manipulateAsync(
    asset.uri,
    [{ resize: { width: 512 } }],
    { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG },
  );

  return {
    uri: manipulated.uri,
    mimeType: 'image/jpeg',
    fileName: `avatar_${Date.now()}.jpg`,
  };
}

export async function uploadAvatarToCloudinary(localFile, upload) {
  const form = new FormData();
  form.append('file', {
    uri: localFile.uri,
    type: localFile.mimeType || 'image/jpeg',
    name: localFile.fileName || 'avatar.jpg',
  });
  form.append('api_key', upload.apiKey);
  form.append('timestamp', String(upload.timestamp));
  form.append('signature', upload.signature);
  form.append('public_id', upload.publicId);

  const response = await fetch(upload.uploadUrl, {
    method: 'POST',
    body: form,
  });

  const json = await response.json();
  if (!response.ok || !json.secure_url) {
    const error = new Error(json.error?.message || 'Cloudinary upload failed');
    error.code = 'CLOUDINARY_UPLOAD_FAILED';
    throw error;
  }

  return {
    publicId: json.public_id,
    secureUrl: json.secure_url,
  };
}
