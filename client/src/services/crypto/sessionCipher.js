import { API_BASE_URL } from '../../constants/config';
import keyManager from './keyManager';
import cryptoStore from './cryptoStore';
import senderKeys from './senderKeys';
import {
  isE2eEnabled,
  isPlaintextDev,
  DECRYPT_FAILED_PLACEHOLDER,
  GROUP_KEY_PENDING_PLACEHOLDER,
  CIPHER_PREFIX,
  GROUP_CIPHER_PREFIX,
  LEGACY_GROUP_PENDING_PREFIX,
} from './e2eConfig';
import { encodeBase64, decodeBase64 } from 'tweetnacl-util';

async function authFetch(path, { accessToken, method = 'GET', body } = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: body != null ? JSON.stringify(body) : undefined,
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    const message = json?.error?.message || 'Key API request failed';
    const error = new Error(message);
    error.code = json?.error?.code || 'KEY_API_FAILED';
    throw error;
  }
  return json.data;
}

export async function ensureKeysRegistered({ accessToken, deviceId }) {
  if (!isE2eEnabled() || !accessToken || !deviceId) {
    return { uploaded: false, reason: 'e2e_disabled' };
  }

  try {
    const { uploadPayload, lowOnPreKeys } = await keyManager.ensureLocalKeys(deviceId);

    let existing = null;
    try {
      existing = await authFetch('/keys/bundle', { accessToken });
    } catch {
      existing = null;
    }

    if (!existing?.bundle) {
      await authFetch('/keys/bundle', {
        accessToken,
        method: 'POST',
        body: uploadPayload,
      });
    } else if (lowOnPreKeys || existing.bundle.lowOnPreKeys) {
      const fresh = await keyManager.topUpLocalPreKeys(deviceId, 20);
      if (fresh.length) {
        await authFetch('/keys/prekeys', {
          accessToken,
          method: 'POST',
          body: { oneTimePreKeys: fresh },
        });
      }
    } else if (!existing.bundle.signingKey && uploadPayload.signingKey) {
      await authFetch('/keys/bundle', {
        accessToken,
        method: 'POST',
        body: uploadPayload,
      });
    }

    return { uploaded: true };
  } catch {
    return { uploaded: false, reason: 'register_failed' };
  }
}

async function fetchPeerBundle(accessToken, peerUserId) {
  const data = await authFetch(`/keys/users/${peerUserId}`, { accessToken });
  const bundles = data?.bundles || [];
  if (!bundles.length) {
    throw new Error('Peer has no key bundle');
  }
  return bundles[0];
}

async function ensureOutboundSession({ accessToken, localDeviceId, peerUserId }) {
  const existing = await cryptoStore.findSessionForPeer(peerUserId);
  if (existing?.rootKey) {
    return {
      session: existing,
      sessionKey: existing.sessionKey,
      handshake: existing.confirmed ? null : existing.pendingHandshake || null,
    };
  }

  const bundle = await fetchPeerBundle(accessToken, peerUserId);
  return keyManager.establishOutboundSession({
    localDeviceId,
    peerUserId,
    bundle,
  });
}

export async function encryptTextForPeer({
  accessToken,
  localDeviceId,
  localUserId,
  peerUserId,
  plaintext,
}) {
  if (!isE2eEnabled()) {
    return {
      text: plaintext,
      ciphertext: null,
    };
  }

  const { session, sessionKey, handshake } = await ensureOutboundSession({
    accessToken,
    localDeviceId,
    peerUserId,
  });

  const local = await keyManager.loadOrCreateIdentity(localDeviceId);
  const encrypted = await keyManager.encryptWithSession(
    session,
    sessionKey,
    plaintext,
  );

  const envelope = {
    v: 1,
    senderUserId: localUserId,
    senderDeviceId: localDeviceId,
    peerDeviceId: session.peerDeviceId,
    registrationId: local.registrationId,
    n: encodeBase64(encrypted.nonce),
    c: encodeBase64(encrypted.ciphertext),
    ctr: encrypted.sendCount,
    handshake: handshake || undefined,
  };

  return {
    text: isPlaintextDev() ? plaintext : '',
    ciphertext: keyManager.packCipherPayload(envelope),
  };
}

export async function encryptTextForGroup({
  accessToken,
  localDeviceId,
  localUserId,
  chatId,
  peerUserIds = [],
  plaintext,
}) {
  if (!isE2eEnabled()) {
    return {
      text: plaintext,
      ciphertext: null,
    };
  }

  const { localKey, envelopeBase } = await senderKeys.encryptGroupMessageBody({
    chatId,
    userId: localUserId,
    deviceId: localDeviceId,
    plaintext,
  });

  const needed = await senderKeys.peersNeedingDistribution(
    chatId,
    localDeviceId,
    peerUserIds,
  );

  const dist = [];
  const seedPlain = senderKeys.buildDistributionPlain({
    chatId,
    userId: localUserId,
    deviceId: localDeviceId,
    seed: localKey.seed,
  });

  for (const peerUserId of needed) {
    try {
      const wrapped = await encryptTextForPeer({
        accessToken,
        localDeviceId,
        localUserId,
        peerUserId,
        plaintext: seedPlain,
      });
      if (wrapped.ciphertext) {
        dist.push({
          peerUserId: String(peerUserId),
          ciphertext: wrapped.ciphertext,
        });
        await cryptoStore.markSenderKeyDistributed(
          chatId,
          localDeviceId,
          peerUserId,
        );
      }
    } catch {
      /* peer without keys — they will see key-pending placeholder until keys exist */
    }
  }

  return {
    text: isPlaintextDev() ? plaintext : '',
    ciphertext: senderKeys.packGroupPayload({
      ...envelopeBase,
      dist: dist.length ? dist : undefined,
    }),
  };
}

async function ingestDistributionWraps({ localDeviceId, localUserId, envelope, senderUserId }) {
  if (!Array.isArray(envelope?.dist) || !envelope.dist.length) return;
  for (const wrap of envelope.dist) {
    if (String(wrap.peerUserId) !== String(localUserId) || !wrap.ciphertext) {
      continue;
    }
    const opened = await decryptIncomingMessage({
      localDeviceId,
      message: {
        ciphertext: wrap.ciphertext,
        senderId: senderUserId || envelope.senderUserId,
        type: 'text',
      },
    });
    if (opened.decrypted && opened.text) {
      try {
        await senderKeys.saveRemoteSenderKeyFromPlain(opened.text);
      } catch {
        /* ignore */
      }
    }
  }
}

export async function decryptIncomingMessage({ localDeviceId, localUserId = null, message }) {
  if (!isE2eEnabled()) {
    return {
      text: message?.text || message?.plaintextPreview || '',
      decrypted: false,
    };
  }

  const ciphertext = message?.ciphertext;
  if (!ciphertext) {
    if (message?.text || message?.plaintextPreview) {
      return {
        text: message.text || message.plaintextPreview,
        decrypted: false,
      };
    }
    return { text: DECRYPT_FAILED_PLACEHOLDER, decrypted: false, failed: true };
  }

  const cipherStr = String(ciphertext);

  if (cipherStr.startsWith(LEGACY_GROUP_PENDING_PREFIX)) {
    return {
      text: GROUP_KEY_PENDING_PLACEHOLDER,
      decrypted: false,
      failed: true,
    };
  }

  if (cipherStr.startsWith(GROUP_CIPHER_PREFIX)) {
    try {
      const envelope = senderKeys.unpackGroupPayload(cipherStr);
      if (!envelope?.c || !envelope?.n) {
        return {
          text: GROUP_KEY_PENDING_PLACEHOLDER,
          decrypted: false,
          failed: true,
        };
      }

      await ingestDistributionWraps({
        localDeviceId,
        localUserId,
        envelope,
        senderUserId: envelope.senderUserId || message.senderId,
      });

      const plain = await senderKeys.decryptGroupMessageBody(envelope);
      if (plain == null) {
        return {
          text: GROUP_KEY_PENDING_PLACEHOLDER,
          decrypted: false,
          failed: true,
        };
      }
      return { text: plain, decrypted: true };
    } catch {
      return {
        text: GROUP_KEY_PENDING_PLACEHOLDER,
        decrypted: false,
        failed: true,
      };
    }
  }

  if (!cipherStr.startsWith(CIPHER_PREFIX)) {
    if (message?.text || message?.plaintextPreview) {
      return {
        text: message.text || message.plaintextPreview,
        decrypted: false,
      };
    }
    return { text: DECRYPT_FAILED_PLACEHOLDER, decrypted: false, failed: true };
  }

  try {
    const envelope = keyManager.unpackCipherPayload(ciphertext);
    if (!envelope?.c || !envelope?.n) {
      return { text: DECRYPT_FAILED_PLACEHOLDER, decrypted: false, failed: true };
    }

    const peerUserId = envelope.senderUserId || message.senderId;
    const peerDeviceId = envelope.senderDeviceId;
    let sessionEntry = await cryptoStore.findSessionForPeer(peerUserId, peerDeviceId);
    let sessionKey = sessionEntry?.sessionKey;

    if (!sessionEntry && envelope.handshake?.ephemeralPublic) {
      const established = await keyManager.establishInboundSession({
        localDeviceId,
        peerUserId,
        peerDeviceId,
        handshake: envelope.handshake,
        theirIdentityKey: envelope.handshake.initiatorIdentityKey,
      });
      sessionEntry = established.session;
      sessionKey = established.sessionKey;
    }

    if (!sessionEntry?.rootKey || !sessionKey) {
      return { text: DECRYPT_FAILED_PLACEHOLDER, decrypted: false, failed: true };
    }

    const plain = await keyManager.decryptWithSession(
      sessionEntry,
      sessionKey,
      decodeBase64(envelope.c),
      decodeBase64(envelope.n),
      envelope.ctr,
    );

    if (plain == null) {
      return { text: DECRYPT_FAILED_PLACEHOLDER, decrypted: false, failed: true };
    }

    await cryptoStore.markSessionConfirmed(sessionKey);

    const outbound = await cryptoStore.findSessionForPeer(peerUserId, peerDeviceId);
    if (outbound?.sessionKey) {
      await cryptoStore.markSessionConfirmed(outbound.sessionKey);
    }

    if (typeof plain === 'string' && plain.includes('"kind":"sk_seed"')) {
      try {
        await senderKeys.saveRemoteSenderKeyFromPlain(plain);
      } catch {
        /* ignore */
      }
    }

    return { text: plain, decrypted: true };
  } catch {
    return { text: DECRYPT_FAILED_PLACEHOLDER, decrypted: false, failed: true };
  }
}

export async function maybeDecryptMessageList(localDeviceId, messages, localUserId = null) {
  if (!Array.isArray(messages) || !messages.length) return messages || [];
  if (!isE2eEnabled()) return messages;

  const next = [];
  for (const message of messages) {
    if (message.type !== 'text' || !message.ciphertext) {
      next.push(message);
      continue;
    }
    const result = await decryptIncomingMessage({
      localDeviceId,
      localUserId,
      message,
    });
    next.push({
      ...message,
      text: result.text,
      decryptFailed: Boolean(result.failed),
    });
  }
  return next;
}

export default {
  ensureKeysRegistered,
  encryptTextForPeer,
  encryptTextForGroup,
  decryptIncomingMessage,
  maybeDecryptMessageList,
};
