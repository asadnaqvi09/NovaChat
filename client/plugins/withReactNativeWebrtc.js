const {
  withAndroidManifest,
  withInfoPlist,
  AndroidConfig,
} = require('expo/config-plugins');

const ANDROID_PERMISSIONS = [
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.BLUETOOTH',
  'android.permission.BLUETOOTH_CONNECT',
  'android.permission.CAMERA',
  'android.permission.CHANGE_NETWORK_STATE',
  'android.permission.INTERNET',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.RECORD_AUDIO',
];

function withReactNativeWebrtc(config, props = {}) {
  const cameraPermission =
    props.cameraPermission ||
    'NovaChat needs camera access for video calls.';
  const microphonePermission =
    props.microphonePermission ||
    'NovaChat needs microphone access for voice and video calls.';

  config = withInfoPlist(config, (cfg) => {
    cfg.modResults.NSCameraUsageDescription = cameraPermission;
    cfg.modResults.NSMicrophoneUsageDescription = microphonePermission;
    const modes = new Set(cfg.modResults.UIBackgroundModes || []);
    modes.add('audio');
    modes.add('voip');
    cfg.modResults.UIBackgroundModes = Array.from(modes);
    return cfg;
  });

  config = withAndroidManifest(config, (cfg) => {
    ANDROID_PERMISSIONS.forEach((permission) => {
      AndroidConfig.Permissions.ensurePermission(cfg.modResults, permission);
    });
    return cfg;
  });

  return config;
}

module.exports = withReactNativeWebrtc;
