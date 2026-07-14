export const E2E_ENABLED = process.env.EXPO_PUBLIC_E2E_ENABLED === 'true';
export const PLAINTEXT_DEV = process.env.EXPO_PUBLIC_PLAINTEXT_DEV !== 'false';

export function isE2eEnabled() {
  return E2E_ENABLED;
}

export function isPlaintextDev() {
  return PLAINTEXT_DEV;
}

export const DECRYPT_FAILED_PLACEHOLDER = 'Unable to decrypt message';
export const GROUP_KEY_PENDING_PLACEHOLDER = 'Encrypted group message (keys not available)';
export const CIPHER_PREFIX = 'nc1.';
export const GROUP_CIPHER_PREFIX = 'nc1.sk1.';
export const LEGACY_GROUP_PENDING_PREFIX = 'nc1.group_pending.';

export const E2E_THREAT_MODEL_LINES = [
  'NovaChat uses Signal-inspired keys (X3DH-style handshake + NaCl secretbox). It is not a full Signal Protocol / Double Ratchet implementation.',
  'The server stores only public key material and opaque ciphertext. It still sees metadata: who you talk to, when, group membership, and message size.',
  'Direct chats encrypt end-to-end when both devices have uploaded keys. Group chats use sender-key scaffolding (pair-wise wrap of a shared sender seed).',
];

export default {
  E2E_ENABLED,
  PLAINTEXT_DEV,
  isE2eEnabled,
  isPlaintextDev,
  DECRYPT_FAILED_PLACEHOLDER,
  GROUP_KEY_PENDING_PLACEHOLDER,
  CIPHER_PREFIX,
  GROUP_CIPHER_PREFIX,
  LEGACY_GROUP_PENDING_PREFIX,
  E2E_THREAT_MODEL_LINES,
};
