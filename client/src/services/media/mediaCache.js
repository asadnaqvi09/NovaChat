import * as FileSystem from 'expo-file-system/legacy';

const CACHE = new Map();
const MAX_ENTRIES = 80;
const CACHE_FOLDER = 'novachat-media';
const MAX_CACHE_BYTES = 512 * 1024 * 1024;

function getCacheRootUri() {
  const root = FileSystem.cacheDirectory;
  if (!root) return null;
  return `${root}${CACHE_FOLDER}/`;
}

async function ensureCacheDir() {
  const uri = getCacheRootUri();
  if (!uri) {
    const error = new Error('Cache storage is unavailable on this device');
    error.code = 'CACHE_UNAVAILABLE';
    throw error;
  }

  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(uri, { intermediates: true });
  }
  return uri;
}

async function measureDirectory(dirUri) {
  let bytes = 0;
  let fileCount = 0;
  const names = await FileSystem.readDirectoryAsync(dirUri);

  for (const name of names) {
    const childUri = `${dirUri}${name}`;
    const info = await FileSystem.getInfoAsync(childUri);

    if (!info.exists) continue;

    if (info.isDirectory) {
      const nested = await measureDirectory(
        childUri.endsWith('/') ? childUri : `${childUri}/`
      );
      bytes += nested.bytes;
      fileCount += nested.fileCount;
    } else {
      bytes += typeof info.size === 'number' ? info.size : 0;
      fileCount += 1;
    }
  }

  return { bytes, fileCount };
}

export function formatCacheBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';

  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const decimals = unitIndex === 0 ? 0 : value < 10 ? 1 : 0;
  return `${value.toFixed(decimals)} ${units[unitIndex]}`;
}

export function getCachedMediaUrl(key) {
  if (!key) return null;
  return CACHE.get(String(key)) || null;
}

export function setCachedMediaUrl(key, url) {
  if (!key || !url) return;
  if (CACHE.size >= MAX_ENTRIES) {
    const firstKey = CACHE.keys().next().value;
    CACHE.delete(firstKey);
  }
  CACHE.set(String(key), url);
}

export async function getMediaCacheDirectory() {
  return ensureCacheDir();
}

export async function getMediaCacheStats() {
  try {
    const uri = getCacheRootUri();
    let bytes = 0;
    let fileCount = 0;

    if (uri) {
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists && info.isDirectory) {
        const measured = await measureDirectory(uri);
        bytes = measured.bytes;
        fileCount = measured.fileCount;
      }
    }

    return {
      bytes,
      fileCount,
      memoryEntries: CACHE.size,
      maxEntries: MAX_ENTRIES,
      maxCacheBytes: MAX_CACHE_BYTES,
      formattedBytes: formatCacheBytes(bytes),
      formattedMaxBytes: formatCacheBytes(MAX_CACHE_BYTES),
      available: Boolean(uri),
    };
  } catch (error) {
    const next = new Error(error?.message || 'Could not read media cache');
    next.code = error?.code || 'CACHE_STATS_FAILED';
    throw next;
  }
}

export async function clearMediaCache() {
  CACHE.clear();

  try {
    const uri = getCacheRootUri();
    if (!uri) {
      return { cleared: true, available: false };
    }

    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }

    await FileSystem.makeDirectoryAsync(uri, { intermediates: true });
    return { cleared: true, available: true };
  } catch (error) {
    const next = new Error(error?.message || 'Could not clear media cache');
    next.code = error?.code || 'CACHE_CLEAR_FAILED';
    throw next;
  }
}

export default {
  getCachedMediaUrl,
  setCachedMediaUrl,
  clearMediaCache,
  getMediaCacheStats,
  getMediaCacheDirectory,
  formatCacheBytes,
  MAX_ENTRIES,
  MAX_CACHE_BYTES,
};
