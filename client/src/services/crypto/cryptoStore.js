import * as SecureStore from 'expo-secure-store';
import { getDatabase, runSql, getFirstSql, getAllSql } from '../storage/sqlite';

const IDENTITY_KEY_PREFIX = 'novachat.e2e.identity.';

let schemaReady = false;

async function ensureSchema() {
  if (schemaReady) return;
  const db = await getDatabase();
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS e2e_otpk (
      device_id TEXT NOT NULL,
      key_id INTEGER NOT NULL,
      secret_key TEXT NOT NULL,
      public_key TEXT NOT NULL,
      PRIMARY KEY (device_id, key_id)
    );
    CREATE TABLE IF NOT EXISTS e2e_sessions (
      session_key TEXT PRIMARY KEY NOT NULL,
      peer_user_id TEXT NOT NULL,
      peer_device_id TEXT NOT NULL,
      root_key TEXT NOT NULL,
      send_count INTEGER NOT NULL DEFAULT 0,
      recv_count INTEGER NOT NULL DEFAULT 0,
      their_identity TEXT,
      confirmed INTEGER NOT NULL DEFAULT 0,
      pending_handshake TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_e2e_sessions_peer
      ON e2e_sessions(peer_user_id, peer_device_id);
    CREATE TABLE IF NOT EXISTS e2e_sender_keys (
      chat_id TEXT NOT NULL,
      owner_user_id TEXT NOT NULL,
      owner_device_id TEXT NOT NULL,
      seed TEXT NOT NULL,
      chain_index INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (chat_id, owner_user_id, owner_device_id)
    );
    CREATE TABLE IF NOT EXISTS e2e_sender_dist (
      chat_id TEXT NOT NULL,
      owner_device_id TEXT NOT NULL,
      peer_user_id TEXT NOT NULL,
      distributed_at TEXT NOT NULL,
      PRIMARY KEY (chat_id, owner_device_id, peer_user_id)
    );
  `);

  await migrateSessionsColumns();
  schemaReady = true;
}

async function migrateSessionsColumns() {
  try {
    await runSql(
      'ALTER TABLE e2e_sessions ADD COLUMN confirmed INTEGER NOT NULL DEFAULT 0',
    );
  } catch {
    /* column exists */
  }
  try {
    await runSql('ALTER TABLE e2e_sessions ADD COLUMN pending_handshake TEXT');
  } catch {
    /* column exists */
  }
}

async function saveIdentityRecord(deviceId, record) {
  await SecureStore.setItemAsync(
    `${IDENTITY_KEY_PREFIX}${deviceId}`,
    JSON.stringify(record),
  );
}

async function loadIdentityRecord(deviceId) {
  const raw = await SecureStore.getItemAsync(`${IDENTITY_KEY_PREFIX}${deviceId}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function clearIdentityRecord(deviceId) {
  try {
    await SecureStore.deleteItemAsync(`${IDENTITY_KEY_PREFIX}${deviceId}`);
  } catch {
    /* ignore */
  }
}

async function replaceOneTimePreKeys(deviceId, keys) {
  await ensureSchema();
  await runSql('DELETE FROM e2e_otpk WHERE device_id = ?', [deviceId]);
  for (const key of keys) {
    await runSql(
      `INSERT INTO e2e_otpk (device_id, key_id, secret_key, public_key)
       VALUES (?, ?, ?, ?)`,
      [deviceId, key.keyId, key.secretKey, key.publicKey],
    );
  }
}

async function getOneTimePreKeySecret(deviceId, keyId) {
  await ensureSchema();
  const row = await getFirstSql(
    'SELECT secret_key, public_key FROM e2e_otpk WHERE device_id = ? AND key_id = ?',
    [deviceId, keyId],
  );
  if (!row) return null;
  return {
    keyId,
    secretKey: row.secret_key,
    publicKey: row.public_key,
  };
}

async function deleteOneTimePreKey(deviceId, keyId) {
  await ensureSchema();
  await runSql('DELETE FROM e2e_otpk WHERE device_id = ? AND key_id = ?', [
    deviceId,
    keyId,
  ]);
}

async function listOneTimePreKeyIds(deviceId) {
  await ensureSchema();
  const rows = await getAllSql(
    'SELECT key_id FROM e2e_otpk WHERE device_id = ? ORDER BY key_id ASC',
    [deviceId],
  );
  return rows.map((r) => r.key_id);
}

function mapSessionRow(row) {
  if (!row) return null;
  let pendingHandshake = null;
  if (row.pending_handshake) {
    try {
      pendingHandshake = JSON.parse(row.pending_handshake);
    } catch {
      pendingHandshake = null;
    }
  }
  return {
    sessionKey: row.session_key,
    peerUserId: row.peer_user_id,
    peerDeviceId: row.peer_device_id,
    rootKey: row.root_key,
    sendCount: row.send_count,
    recvCount: row.recv_count,
    theirIdentity: row.their_identity,
    confirmed: Boolean(row.confirmed),
    pendingHandshake,
  };
}

async function saveSession(sessionKey, session) {
  await ensureSchema();
  await runSql(
    `INSERT OR REPLACE INTO e2e_sessions
      (session_key, peer_user_id, peer_device_id, root_key, send_count, recv_count,
       their_identity, confirmed, pending_handshake, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      sessionKey,
      session.peerUserId,
      session.peerDeviceId,
      session.rootKey,
      session.sendCount || 0,
      session.recvCount || 0,
      session.theirIdentity || null,
      session.confirmed ? 1 : 0,
      session.pendingHandshake ? JSON.stringify(session.pendingHandshake) : null,
      new Date().toISOString(),
    ],
  );
}

async function loadSession(sessionKey) {
  await ensureSchema();
  const row = await getFirstSql(
    'SELECT * FROM e2e_sessions WHERE session_key = ?',
    [sessionKey],
  );
  return mapSessionRow(row);
}

async function findSessionForPeer(peerUserId, peerDeviceId = null) {
  await ensureSchema();
  if (peerDeviceId) {
    const row = await getFirstSql(
      `SELECT * FROM e2e_sessions
       WHERE peer_user_id = ? AND peer_device_id = ?
       ORDER BY updated_at DESC LIMIT 1`,
      [peerUserId, peerDeviceId],
    );
    return mapSessionRow(row);
  }
  const row = await getFirstSql(
    `SELECT * FROM e2e_sessions
     WHERE peer_user_id = ?
     ORDER BY updated_at DESC LIMIT 1`,
    [peerUserId],
  );
  return mapSessionRow(row);
}

async function markSessionConfirmed(sessionKey) {
  const session = await loadSession(sessionKey);
  if (!session) return;
  await saveSession(sessionKey, {
    ...session,
    confirmed: true,
    pendingHandshake: null,
  });
}

async function saveSenderKey({ chatId, ownerUserId, ownerDeviceId, seed, chainIndex }) {
  await ensureSchema();
  await runSql(
    `INSERT OR REPLACE INTO e2e_sender_keys
      (chat_id, owner_user_id, owner_device_id, seed, chain_index, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      String(chatId),
      String(ownerUserId),
      String(ownerDeviceId),
      seed,
      chainIndex || 0,
      new Date().toISOString(),
    ],
  );
}

async function loadSenderKey(chatId, ownerUserId, ownerDeviceId) {
  await ensureSchema();
  const row = await getFirstSql(
    `SELECT * FROM e2e_sender_keys
     WHERE chat_id = ? AND owner_user_id = ? AND owner_device_id = ?`,
    [String(chatId), String(ownerUserId), String(ownerDeviceId)],
  );
  if (!row) return null;
  return {
    chatId: row.chat_id,
    ownerUserId: row.owner_user_id,
    ownerDeviceId: row.owner_device_id,
    seed: row.seed,
    chainIndex: row.chain_index,
  };
}

async function markSenderKeyDistributed(chatId, ownerDeviceId, peerUserId) {
  await ensureSchema();
  await runSql(
    `INSERT OR REPLACE INTO e2e_sender_dist
      (chat_id, owner_device_id, peer_user_id, distributed_at)
     VALUES (?, ?, ?, ?)`,
    [String(chatId), String(ownerDeviceId), String(peerUserId), new Date().toISOString()],
  );
}

async function hasSenderKeyDistributed(chatId, ownerDeviceId, peerUserId) {
  await ensureSchema();
  const row = await getFirstSql(
    `SELECT peer_user_id FROM e2e_sender_dist
     WHERE chat_id = ? AND owner_device_id = ? AND peer_user_id = ?`,
    [String(chatId), String(ownerDeviceId), String(peerUserId)],
  );
  return Boolean(row);
}

export default {
  ensureSchema,
  saveIdentityRecord,
  loadIdentityRecord,
  clearIdentityRecord,
  replaceOneTimePreKeys,
  getOneTimePreKeySecret,
  deleteOneTimePreKey,
  listOneTimePreKeyIds,
  saveSession,
  loadSession,
  findSessionForPeer,
  markSessionConfirmed,
  saveSenderKey,
  loadSenderKey,
  markSenderKeyDistributed,
  hasSenderKeyDistributed,
};
