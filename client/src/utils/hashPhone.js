import * as Crypto from 'expo-crypto';

export async function hashPhoneE164(e164) {
  const normalized = String(e164 || '').trim();
  if (!normalized) return null;
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, normalized);
}

export async function hashPhoneList(e164List) {
  const hashes = [];
  for (const phone of e164List) {
    const hash = await hashPhoneE164(phone);
    if (hash) hashes.push(hash);
  }
  return [...new Set(hashes)];
}

export default { hashPhoneE164, hashPhoneList };
