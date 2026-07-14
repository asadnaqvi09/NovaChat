import nacl from 'tweetnacl';
import { decodeUTF8, encodeUTF8, encodeBase64, decodeBase64 } from 'tweetnacl-util';
import cryptoStore from './cryptoStore';
import keyManager from './keyManager';
import { GROUP_CIPHER_PREFIX } from './e2eConfig';

async function getOrCreateLocalSenderKey(chatId, userId, deviceId) {
  const existing = await cryptoStore.loadSenderKey(chatId, userId, deviceId);
  if (existing?.seed) return existing;

  const seed = encodeBase64(nacl.randomBytes(32));
  const record = {
    chatId: String(chatId),
    ownerUserId: String(userId),
    ownerDeviceId: String(deviceId),
    seed,
    chainIndex: 0,
  };
  await cryptoStore.saveSenderKey(record);
  return record;
}

async function deriveMessageKey(seedB64, chainIndex) {
  const seed = decodeBase64(seedB64);
  const indexBytes = new Uint8Array(4);
  new DataView(indexBytes.buffer).setUint32(0, chainIndex >>> 0, false);
  return keyManager.sha256Bytes(keyManager.concatBytes(seed, indexBytes));
}

function packGroupPayload(envelope) {
  return `${GROUP_CIPHER_PREFIX}${encodeBase64(decodeUTF8(JSON.stringify(envelope)))}`;
}

function unpackGroupPayload(ciphertext) {
  if (!ciphertext || !String(ciphertext).startsWith(GROUP_CIPHER_PREFIX)) {
    return null;
  }
  try {
    const raw = encodeUTF8(
      decodeBase64(String(ciphertext).slice(GROUP_CIPHER_PREFIX.length)),
    );
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function peersNeedingDistribution(chatId, ownerDeviceId, peerUserIds) {
  const needed = [];
  for (const peerUserId of peerUserIds) {
    const id = String(peerUserId);
    const already = await cryptoStore.hasSenderKeyDistributed(
      chatId,
      ownerDeviceId,
      id,
    );
    if (!already) needed.push(id);
  }
  return needed;
}

async function encryptGroupMessageBody({ chatId, userId, deviceId, plaintext }) {
  const localKey = await getOrCreateLocalSenderKey(chatId, userId, deviceId);
  const chainIndex = localKey.chainIndex;
  const messageKey = await deriveMessageKey(localKey.seed, chainIndex);
  const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
  const boxed = nacl.secretbox(decodeUTF8(String(plaintext)), nonce, messageKey);
  if (!boxed) {
    throw new Error('Group encryption failed');
  }

  await cryptoStore.saveSenderKey({
    ...localKey,
    chainIndex: chainIndex + 1,
  });

  return {
    localKey,
    chainIndex,
    envelopeBase: {
      v: 1,
      kind: 'sk_msg',
      chatId: String(chatId),
      senderUserId: String(userId),
      senderDeviceId: String(deviceId),
      chainIndex,
      n: encodeBase64(nonce),
      c: encodeBase64(boxed),
    },
  };
}

async function saveRemoteSenderKeyFromPlain(plain) {
  let payload = plain;
  if (typeof plain === 'string') {
    payload = JSON.parse(plain);
  }
  if (!payload?.seed || !payload?.chatId || !payload?.senderUserId || !payload?.senderDeviceId) {
    return false;
  }
  await cryptoStore.saveSenderKey({
    chatId: String(payload.chatId),
    ownerUserId: String(payload.senderUserId),
    ownerDeviceId: String(payload.senderDeviceId),
    seed: payload.seed,
    chainIndex: 0,
  });
  return true;
}

async function decryptGroupMessageBody(envelope) {
  const record = await cryptoStore.loadSenderKey(
    envelope.chatId,
    envelope.senderUserId,
    envelope.senderDeviceId,
  );
  if (!record?.seed) return null;

  const messageKey = await deriveMessageKey(record.seed, envelope.chainIndex);
  const opened = nacl.secretbox.open(
    decodeBase64(envelope.c),
    decodeBase64(envelope.n),
    messageKey,
  );
  if (!opened) return null;
  return encodeUTF8(opened);
}

function buildDistributionPlain({ chatId, userId, deviceId, seed }) {
  return JSON.stringify({
    v: 1,
    kind: 'sk_seed',
    chatId: String(chatId),
    senderUserId: String(userId),
    senderDeviceId: String(deviceId),
    seed,
  });
}

export default {
  getOrCreateLocalSenderKey,
  peersNeedingDistribution,
  encryptGroupMessageBody,
  decryptGroupMessageBody,
  saveRemoteSenderKeyFromPlain,
  buildDistributionPlain,
  packGroupPayload,
  unpackGroupPayload,
};
