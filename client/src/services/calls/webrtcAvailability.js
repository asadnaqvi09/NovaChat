let webrtcModule = null;
let probed = false;

export function isWebrtcAvailable() {
  if (probed) return Boolean(webrtcModule);
  probed = true;
  try {
    // eslint-disable-next-line global-require, import/no-extraneous-dependencies
    const mod = require('react-native-webrtc');
    if (typeof mod.registerGlobals === 'function') {
      mod.registerGlobals();
    }
    webrtcModule = mod;
  } catch {
    webrtcModule = null;
  }
  return Boolean(webrtcModule);
}

export function getWebrtcModule() {
  return isWebrtcAvailable() ? webrtcModule : null;
}

export default {
  isWebrtcAvailable,
  getWebrtcModule,
};
