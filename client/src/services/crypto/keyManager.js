import nacl from 'tweetnacl';
import { decodeUTF8, encodeUTF8, encodeBase64, decodeBase64 } from 'tweetnacl-util';
import * as ExpoCrypto from 'expo-crypto';
import { runSql } from '../storage/sqlite';
import cryptoStore from './cryptoStore';
import { CIPHER_PREFIX } from './e2eConfig';

const INITIAL_OTP_COUNT = 20;

function randomRegistrationId() {
  const bytes = nacl.randomBytes(2);
  return ((bytes[0] << 8) | bytes[1]) % 16380 || 1;
}

function concatBytes(...arrays) {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

async function sha256Bytes(bytes) {
  const base64 = encodeBase64(bytes);
  const digest = await ExpoCrypto.digestStringAsync(
    ExpoCrypto.CryptoDigestAlgorithm.SHA256,
    base64,
    { encoding: ExpoCrypto.CryptoEncoding.BASE64 },
  );
  return decodeBase64(digest);
}

function encodeKeyPair(kp) {
  return {
    publicKey: encodeBase64(kp.publicKey),
    secretKey: encodeBase64(kp.secretKey),
  };
}

function decodeBoxKeyPair(record) {
  return {
    publicKey: decodeBase64(record.publicKey),
    secretKey: decodeBase64(record.secretKey),
  };
}

function sessionKeyFor(peerUserId, peerDeviceId) {
  return `${peerUserId}:${peerDeviceId}`;
}

function verifySignedPreKey(bundle) {
  if (!bundle?.signingKey || !bundle?.signedPreKey?.publicKey || !bundle?.signedPreKey?.signature) {
    return true;
  }
  try {
    return nacl.sign.detached.verify(
      decodeBase64(bundle.signedPreKey.publicKey),
      decodeBase64(bundle.signedPreKey.signature),
      decodeBase64(bundle.signingKey),
    );
  } catch {
    return false;
  }
}

async function loadOrCreateIdentity(deviceId) {
  let record = await cryptoStore.loadIdentityRecord(deviceId);
  if (record?.identity?.secretKey && record?.signing?.secretKey) {
    return record;
  }

  const identity = encodeKeyPair(nacl.box.keyPair());
  const signing = encodeKeyPair(nacl.sign.keyPair());
  const registrationId = randomRegistrationId();
  const signedPreKeyId = 1;
  const signedBox = nacl.box.keyPair();
  const signature = nacl.sign.detached(
    signedBox.publicKey,
    decodeBase64(signing.secretKey),
  );

  const signedPreKey = {
    keyId: signedPreKeyId,
    publicKey: encodeBase64(signedBox.publicKey),
    secretKey: encodeBase64(signedBox.secretKey),
    signature: encodeBase64(signature),
  };

  const oneTimePairs = [];
  for (let i = 0; i < INITIAL_OTP_COUNT; i += 1) {
    const kp = nacl.box.keyPair();
    oneTimePairs.push({
      keyId: i + 1,
      publicKey: encodeBase64(kp.publicKey),
      secretKey: encodeBase64(kp.secretKey),
    });
  }

  record = {
    deviceId,
    registrationId,
    identity,
    signing,
    signedPreKey,
    createdAt: new Date().toISOString(),
  };

  await cryptoStore.saveIdentityRecord(deviceId, record);
  await cryptoStore.replaceOneTimePreKeys(deviceId, oneTimePairs);
  return record;
}

function buildPublicBundle(record, oneTimePublicKeys) {
  return {
    identityKey: record.identity.publicKey,
    signingKey: record.signing.publicKey,
    signedPreKey: {
      keyId: record.signedPreKey.keyId,
      publicKey: record.signedPreKey.publicKey,
      signature: record.signedPreKey.signature,
    },
    oneTimePreKeys: oneTimePublicKeys,
    registrationId: record.registrationId,
  };
}

async function ensureLocalKeys(deviceId) {
  const record = await loadOrCreateIdentity(deviceId);
  const otpIds = await cryptoStore.listOneTimePreKeyIds(deviceId);
  const oneTimePublicKeys = [];
  for (const keyId of otpIds) {
    const row = await cryptoStore.getOneTimePreKeySecret(deviceId, keyId);
    if (row) {
      oneTimePublicKeys.push({ keyId: row.keyId, publicKey: row.publicKey });
    }
  }
  return {
    record,
    uploadPayload: buildPublicBundle(record, oneTimePublicKeys),
    lowOnPreKeys: oneTimePublicKeys.length < 10,
  };
}

async function topUpLocalPreKeys(deviceId, count = 20) {
  const existingIds = await cryptoStore.listOneTimePreKeyIds(deviceId);
  let nextId = existingIds.length ? Math.max(...existingIds) + 1 : 1;
  const added = [];
  for (let i = 0; i < count; i += 1) {
    const kp = nacl.box.keyPair();
    const item = {
      keyId: nextId + i,
      publicKey: encodeBase64(kp.publicKey),
      secretKey: encodeBase64(kp.secretKey),
    };
    added.push(item);
  }
  for (const item of added) {
    await runInsertOtp(deviceId, item);
  }
  return added.map(({ keyId, publicKey }) => ({ keyId, publicKey }));
}

async function runInsertOtp(deviceId, item) {
  await cryptoStore.ensureSchema();
  await runSql(
    `INSERT OR REPLACE INTO e2e_otpk (device_id, key_id, secret_key, public_key)
     VALUES (?, ?, ?, ?)`,
    [deviceId, item.keyId, item.secretKey, item.publicKey],
  );
}

async function deriveRootKey(parts) {
  return sha256Bytes(concatBytes(...parts));
}

async function establishOutboundSession({ localDeviceId, peerUserId, bundle }) {
  if (!verifySignedPreKey(bundle)) {
    const err = new Error('Peer signed pre-key failed verification');
    err.code = 'SPK_VERIFY_FAILED';
    throw err;
  }

  const local = await loadOrCreateIdentity(localDeviceId);
  const myIdentity = decodeBoxKeyPair(local.identity);
  const theirIdentity = decodeBase64(bundle.identityKey);
  const theirSigned = decodeBase64(bundle.signedPreKey.publicKey);

  const ephemeral = nacl.box.keyPair();
  const dh1 = nacl.box.before(theirSigned, myIdentity.secretKey);
  const dh2 = nacl.box.before(theirIdentity, ephemeral.secretKey);
  const dh3 = nacl.box.before(theirSigned, ephemeral.secretKey);

  const parts = [dh1, dh2, dh3];
  let usedOtpId = null;
  if (bundle.oneTimePreKey?.publicKey) {
    const theirOtp = decodeBase64(bundle.oneTimePreKey.publicKey);
    parts.push(nacl.box.before(theirOtp, ephemeral.secretKey));
    usedOtpId = bundle.oneTimePreKey.keyId;
  }

  const rootKeyBytes = await deriveRootKey(parts);
  const rootKey = encodeBase64(rootKeyBytes);
  const peerDeviceId = bundle.deviceId;
  const key = sessionKeyFor(peerUserId, peerDeviceId);

  const handshake = {
    ephemeralPublic: encodeBase64(ephemeral.publicKey),
    signedPreKeyId: bundle.signedPreKey.keyId,
    oneTimePreKeyId: usedOtpId,
    registrationId: bundle.registrationId,
    initiatorIdentityKey: local.identity.publicKey,
  };

  const session = {
    peerUserId,
    peerDeviceId,
    rootKey,
    sendCount: 0,
    recvCount: 0,
    theirIdentity: bundle.identityKey,
    confirmed: false,
    pendingHandshake: handshake,
  };

  await cryptoStore.saveSession(key, session);
  return { session, sessionKey: key, handshake };
}

async function establishInboundSession({
  localDeviceId,
  peerUserId,
  peerDeviceId,
  handshake,
  theirIdentityKey,
}) {
  const local = await loadOrCreateIdentity(localDeviceId);
  const myIdentity = decodeBoxKeyPair(local.identity);
  const mySigned = decodeBoxKeyPair({
    publicKey: local.signedPreKey.publicKey,
    secretKey: local.signedPreKey.secretKey,
  });
  const theirIdentity = decodeBase64(
    theirIdentityKey || handshake.initiatorIdentityKey,
  );
  const theirEph = decodeBase64(handshake.ephemeralPublic);

  const dh1 = nacl.box.before(theirIdentity, mySigned.secretKey);
  const dh2 = nacl.box.before(theirEph, myIdentity.secretKey);
  const dh3 = nacl.box.before(theirEph, mySigned.secretKey);

  const parts = [dh1, dh2, dh3];
  if (handshake.oneTimePreKeyId != null) {
    const otp = await cryptoStore.getOneTimePreKeySecret(
      localDeviceId,
      handshake.oneTimePreKeyId,
    );
    if (otp) {
      parts.push(nacl.box.before(theirEph, decodeBase64(otp.secretKey)));
      await cryptoStore.deleteOneTimePreKey(localDeviceId, handshake.oneTimePreKeyId);
    }
  }

  const rootKeyBytes = await deriveRootKey(parts);
  const rootKey = encodeBase64(rootKeyBytes);
  const key = sessionKeyFor(peerUserId, peerDeviceId);
  const session = {
    peerUserId,
    peerDeviceId,
    rootKey,
    sendCount: 0,
    recvCount: 0,
    theirIdentity: theirIdentityKey || handshake.initiatorIdentityKey,
    confirmed: true,
    pendingHandshake: null,
  };
  await cryptoStore.saveSession(key, session);
  return { session, sessionKey: key };
}

function buildNonce(counter) {
  const nonce = new Uint8Array(nacl.secretbox.nonceLength);
  const view = new DataView(nonce.buffer);
  view.setUint32(0, counter >>> 0, false);
  view.setUint32(4, (counter ^ 0x9e3779b9) >>> 0, false);
  const salt = nacl.randomBytes(16);
  nonce.set(salt, 8);
  return nonce;
}

async function encryptWithSession(session, sessionKey, plaintext) {
  const nonce = buildNonce(session.sendCount);
  const messageBytes = decodeUTF8(String(plaintext));
  const boxed = nacl.secretbox(messageBytes, nonce, decodeBase64(session.rootKey));
  if (!boxed) {
    throw new Error('Encryption failed');
  }

  const next = {
    ...session,
    sendCount: session.sendCount + 1,
  };
  await cryptoStore.saveSession(sessionKey, next);

  return {
    ciphertext: boxed,
    nonce,
    sendCount: session.sendCount,
  };
}

async function decryptWithSession(session, sessionKey, ciphertextBytes, nonce, counter) {
  const opened = nacl.secretbox.open(
    ciphertextBytes,
    nonce,
    decodeBase64(session.rootKey),
  );
  if (!opened) {
    return null;
  }
  if (typeof counter === 'number' && counter >= session.recvCount) {
    const next = { ...session, recvCount: counter + 1 };
    await cryptoStore.saveSession(sessionKey, next);
  }
  return encodeUTF8(opened);
}

function packCipherPayload(envelope) {
  return `${CIPHER_PREFIX}${encodeBase64(decodeUTF8(JSON.stringify(envelope)))}`;
}

function unpackCipherPayload(ciphertext) {
  if (!ciphertext || !String(ciphertext).startsWith(CIPHER_PREFIX)) {
    return null;
  }
  if (String(ciphertext).startsWith('nc1.sk1.') || String(ciphertext).startsWith('nc1.group_pending.')) {
    return null;
  }
  try {
    const raw = encodeUTF8(decodeBase64(String(ciphertext).slice(CIPHER_PREFIX.length)));
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default {
  loadOrCreateIdentity,
  ensureLocalKeys,
  topUpLocalPreKeys,
  establishOutboundSession,
  establishInboundSession,
  encryptWithSession,
  decryptWithSession,
  packCipherPayload,
  unpackCipherPayload,
  sessionKeyFor,
  decodeBoxKeyPair,
  verifySignedPreKey,
  sha256Bytes,
  concatBytes,
  INITIAL_OTP_COUNT,
};
