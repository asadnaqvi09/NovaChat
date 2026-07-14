import { Audio } from 'expo-av';

const MAX_VOICE_MS = 3 * 60 * 1000;
const WAVEFORM_SAMPLES = 48;

let recording = null;
let meteringSamples = [];

function normalizeMetering(db) {
  if (typeof db !== 'number' || Number.isNaN(db)) return 0.15;
  const clamped = Math.max(-60, Math.min(0, db));
  return Math.max(0.05, Math.min(1, (clamped + 60) / 60));
}

export async function requestMicPermission() {
  const permission = await Audio.requestPermissionsAsync();
  if (!permission.granted) {
    const error = new Error('Microphone permission is required');
    error.code = 'PERMISSION_DENIED';
    throw error;
  }
  return true;
}

export async function startVoiceRecording() {
  await requestMicPermission();
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: true,
    playsInSilentModeIOS: true,
  });

  if (recording) {
    try {
      await recording.stopAndUnloadAsync();
    } catch {
      /* ignore */
    }
    recording = null;
  }

  meteringSamples = [];
  const next = new Audio.Recording();
  await next.prepareToRecordAsync({
    ...Audio.RecordingOptionsPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  next.setOnRecordingStatusUpdate((status) => {
    if (!status?.isRecording) return;
    meteringSamples.push(normalizeMetering(status.metering));
    if (meteringSamples.length > 240) {
      meteringSamples = meteringSamples.slice(-240);
    }
  });
  next.setProgressUpdateInterval(100);
  await next.startAsync();
  recording = next;
  return true;
}

function downsampleWaveform(samples, size = WAVEFORM_SAMPLES) {
  if (!samples.length) {
    return Array.from({ length: size }, () => 0.2);
  }
  const result = [];
  const block = samples.length / size;
  for (let i = 0; i < size; i += 1) {
    const start = Math.floor(i * block);
    const end = Math.floor((i + 1) * block) || start + 1;
    const slice = samples.slice(start, end);
    const avg = slice.reduce((sum, n) => sum + n, 0) / (slice.length || 1);
    result.push(Number(avg.toFixed(3)));
  }
  return result;
}

export async function stopVoiceRecording({ canceled = false } = {}) {
  if (!recording) {
    return null;
  }

  const active = recording;
  recording = null;

  try {
    await active.stopAndUnloadAsync();
  } catch {
    /* already stopped */
  }

  await Audio.setAudioModeAsync({
    allowsRecordingIOS: false,
    playsInSilentModeIOS: true,
  });

  if (canceled) {
    meteringSamples = [];
    return null;
  }

  const uri = active.getURI();
  const status = await active.getStatusAsync().catch(() => null);
  const durationMs = Math.min(
    MAX_VOICE_MS,
    Math.max(0, Math.round(status?.durationMillis || 0)),
  );
  const waveform = downsampleWaveform(meteringSamples);
  meteringSamples = [];

  if (!uri || durationMs < 400) {
    const error = new Error('Voice note is too short');
    error.code = 'VOICE_TOO_SHORT';
    throw error;
  }

  return {
    uri,
    durationMs,
    waveform,
    mimeType: 'audio/m4a',
    fileName: `voice_${Date.now()}.m4a`,
  };
}

export function getMaxVoiceDurationMs() {
  return MAX_VOICE_MS;
}

export default {
  requestMicPermission,
  startVoiceRecording,
  stopVoiceRecording,
  getMaxVoiceDurationMs,
};
