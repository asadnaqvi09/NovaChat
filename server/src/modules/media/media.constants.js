const MAX_VOICE_DURATION_MS = 3 * 60 * 1000;
const MAX_WAVEFORM_SAMPLES = 64;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_VOICE_BYTES = 8 * 1024 * 1024;

const MEDIA_RESOURCE_TYPES = {
  image: 'image',
  voice: 'video',
  video: 'video',
  doc: 'raw',
};

module.exports = {
  MAX_VOICE_DURATION_MS,
  MAX_WAVEFORM_SAMPLES,
  MAX_IMAGE_BYTES,
  MAX_VOICE_BYTES,
  MEDIA_RESOURCE_TYPES,
};
