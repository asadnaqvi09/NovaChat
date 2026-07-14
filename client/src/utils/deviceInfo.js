import { Platform } from 'react-native';
import * as Device from 'expo-device';

export function buildDevicePayload() {
  const platform =
    Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'unknown';

  return {
    platform,
    appVersion: Device.osVersion ? `1.0.0/${Device.osVersion}` : '1.0.0',
    deviceName: Device.modelName || `${platform} device`,
    pushToken: null,
  };
}
