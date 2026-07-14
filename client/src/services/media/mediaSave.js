import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import { getMediaCacheDirectory, setCachedMediaUrl } from './mediaCache';

function guessExtension(uri, mediaKind) {
  const fallback = mediaKind === 'audio' ? 'm4a' : 'jpg';
  try {
    const clean = String(uri || '').split('?')[0];
    const match = clean.match(/\.([a-zA-Z0-9]+)$/);
    if (match?.[1]) return match[1].toLowerCase();
  } catch {}
  return fallback;
}

function granularForKind(mediaKind) {
  return mediaKind === 'audio' ? ['audio'] : ['photo'];
}

async function ensureSavePermission(mediaKind) {
  const granularPermissions = granularForKind(mediaKind);
  const current = await MediaLibrary.getPermissionsAsync(true, granularPermissions);
  if (current.granted) return current;

  const next = await MediaLibrary.requestPermissionsAsync(true, granularPermissions);
  if (!next.granted) {
    const error = new Error('Permission to save media was denied');
    error.code = 'PERMISSION_DENIED';
    throw error;
  }
  return next;
}

async function materializeLocalUri(uri, mediaKind) {
  if (!uri || typeof uri !== 'string') {
    const error = new Error('Nothing to save');
    error.code = 'MISSING_URI';
    throw error;
  }

  if (uri.startsWith('file://')) {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) {
      const error = new Error('Local media file is missing');
      error.code = 'FILE_MISSING';
      throw error;
    }
    return uri;
  }

  const dir = await getMediaCacheDirectory();
  const ext = guessExtension(uri, mediaKind);
  const filename = `save_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const target = `${dir}${filename}`;

  if (/^https?:\/\//i.test(uri)) {
    const downloaded = await FileSystem.downloadAsync(uri, target);
    if (!downloaded?.uri) {
      const error = new Error('Could not download media');
      error.code = 'DOWNLOAD_FAILED';
      throw error;
    }
    setCachedMediaUrl(uri, downloaded.uri);
    return downloaded.uri;
  }

  try {
    await FileSystem.copyAsync({ from: uri, to: target });
    setCachedMediaUrl(uri, target);
    return target;
  } catch (error) {
    const next = new Error(error?.message || 'Could not prepare media for save');
    next.code = 'COPY_FAILED';
    throw next;
  }
}

export async function saveMediaToDevice({ uri, mediaKind = 'photo' } = {}) {
  try {
    await ensureSavePermission(mediaKind);
    const localUri = await materializeLocalUri(uri, mediaKind);
    await MediaLibrary.saveToLibraryAsync(localUri);
    return { saved: true, mediaKind, localUri };
  } catch (error) {
    if (error?.code) throw error;
    const next = new Error(error?.message || 'Could not save media');
    next.code = 'SAVE_FAILED';
    throw next;
  }
}

export function saveErrorToast(error, mediaKind = 'photo') {
  const denied = error?.code === 'PERMISSION_DENIED';
  return {
    type: 'error',
    text1: 'Could not save',
    text2: denied
      ? 'Allow media access in system settings to save files.'
      : error?.message ||
        (mediaKind === 'audio'
          ? 'Voice note could not be saved on this device.'
          : 'Photo could not be saved. Try again.'),
  };
}

export default {
  saveMediaToDevice,
  saveErrorToast,
};
