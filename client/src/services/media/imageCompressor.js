import * as ImageManipulator from 'expo-image-manipulator';

const MAX_WIDTH = 1600;

export async function compressChatImage(uri, { maxWidth = MAX_WIDTH, quality = 0.72 } = {}) {
  if (!uri) {
    throw new Error('Image uri is required');
  }

  const manipulated = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: maxWidth } }],
    {
      compress: quality,
      format: ImageManipulator.SaveFormat.JPEG,
    },
  );

  return {
    uri: manipulated.uri,
    width: manipulated.width,
    height: manipulated.height,
    mimeType: 'image/jpeg',
    fileName: `chat_image_${Date.now()}.jpg`,
  };
}

export default {
  compressChatImage,
};
