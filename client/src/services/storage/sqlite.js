import { Platform } from 'react-native';

/**
 * expo-sqlite's web worker often fails in browsers (MIME / corrupted content),
 * which hangs chat bootstrap forever. Use an in-memory store on web instead.
 * Native still uses expo-sqlite; falls back to memory if open fails.
 */

let backendPromise = null;

function createMemoryBackend() {
  /** @type {Map<string, object>} key = `${chat_id}|${sender_id}|${client_message_id}` */
  const messagesByUnique = new Map();
  /** @type {Map<string, object>} */
  const messagesById = new Map();
  /** @type {Map<string, object>} key = client_message_id */
  const outboxByClientId = new Map();
  let outboxSeq = 1;

  function indexMessage(row) {
    const uniqueKey = `${row.chat_id}|${row.sender_id}|${row.client_message_id}`;
    const existing = messagesByUnique.get(uniqueKey);
    if (existing && existing.id !== row.id) {
      messagesById.delete(existing.id);
    }
    messagesByUnique.set(uniqueKey, row);
    messagesById.set(row.id, row);
  }

  async function runSql(sql, params = []) {
    const normalized = String(sql).replace(/\s+/g, ' ').trim();

    if (normalized.startsWith('INSERT INTO messages')) {
      const row = {
        id: params[0],
        chat_id: params[1],
        sender_id: params[2],
        client_message_id: params[3],
        type: params[4],
        text: params[5],
        status: params[6],
        created_at: params[7],
        updated_at: params[8],
        deleted_at: params[9],
        metadata_json: params[10],
      };
      indexMessage(row);
      return { changes: 1, lastInsertRowId: 0 };
    }

    if (normalized.startsWith('UPDATE messages')) {
      const [status, updatedAt, idOrClientId] = params;
      let changes = 0;
      for (const row of messagesById.values()) {
        if (row.id === idOrClientId || row.client_message_id === idOrClientId) {
          row.status = status;
          row.updated_at = updatedAt;
          changes += 1;
        }
      }
      return { changes, lastInsertRowId: 0 };
    }

    if (normalized.startsWith('DELETE FROM messages')) {
      const [chatId, clientMessageId] = params;
      let changes = 0;
      for (const [id, row] of [...messagesById.entries()]) {
        if (
          row.chat_id === chatId &&
          row.client_message_id === clientMessageId &&
          String(row.id).startsWith('local_')
        ) {
          messagesById.delete(id);
          messagesByUnique.delete(`${row.chat_id}|${row.sender_id}|${row.client_message_id}`);
          changes += 1;
        }
      }
      return { changes, lastInsertRowId: 0 };
    }

    if (normalized.startsWith('INSERT INTO outbox')) {
      const [clientMessageId, chatId, payloadJson, createdAt, updatedAt] = params;
      const existing = outboxByClientId.get(clientMessageId);
      const row = {
        id: existing?.id || outboxSeq++,
        client_message_id: clientMessageId,
        chat_id: chatId,
        payload_json: payloadJson,
        status: 'pending',
        attempts: existing?.attempts || 0,
        last_error: existing?.last_error || null,
        created_at: existing?.created_at || createdAt,
        updated_at: updatedAt,
      };
      outboxByClientId.set(clientMessageId, row);
      return { changes: 1, lastInsertRowId: row.id };
    }

    if (normalized.includes('UPDATE outbox SET status = \'sent\'')) {
      const [updatedAt, clientMessageId] = params;
      const row = outboxByClientId.get(clientMessageId);
      if (row) {
        row.status = 'sent';
        row.updated_at = updatedAt;
      }
      return { changes: row ? 1 : 0, lastInsertRowId: 0 };
    }

    if (normalized.includes('attempts = attempts + 1')) {
      const [lastError, updatedAt, clientMessageId] = params;
      const row = outboxByClientId.get(clientMessageId);
      if (row) {
        row.status = 'pending';
        row.attempts = (row.attempts || 0) + 1;
        row.last_error = lastError;
        row.updated_at = updatedAt;
      }
      return { changes: row ? 1 : 0, lastInsertRowId: 0 };
    }

    return { changes: 0, lastInsertRowId: 0 };
  }

  async function getAllSql(sql, params = []) {
    const normalized = String(sql).replace(/\s+/g, ' ').trim();

    if (normalized.includes('FROM messages') && normalized.includes('WHERE chat_id = ?')) {
      const [chatId, limit] = params;
      return [...messagesById.values()]
        .filter((row) => row.chat_id === chatId && row.deleted_at == null)
        .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
        .slice(0, Number(limit) || 80);
    }

    if (normalized.includes('FROM messages') && normalized.includes('text LIKE')) {
      const [like, limit] = params;
      const needle = String(like || '').replace(/%/g, '').toLowerCase();
      return [...messagesById.values()]
        .filter(
          (row) =>
            row.deleted_at == null &&
            row.type === 'text' &&
            String(row.text || '')
              .toLowerCase()
              .includes(needle),
        )
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .slice(0, Number(limit) || 30);
    }

    if (normalized.includes('FROM outbox') && normalized.includes("status = 'pending'")) {
      const [limit] = params;
      return [...outboxByClientId.values()]
        .filter((row) => row.status === 'pending')
        .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
        .slice(0, Number(limit) || 20);
    }

    return [];
  }

  async function getFirstSql(sql, params = []) {
    const normalized = String(sql).replace(/\s+/g, ' ').trim();

    if (normalized.includes('FROM messages') && normalized.includes('client_message_id')) {
      const [chatId, senderId, clientMessageId] = params;
      return (
        messagesByUnique.get(`${chatId}|${senderId}|${clientMessageId}`) || null
      );
    }

    if (normalized.includes('FROM messages') && normalized.includes('WHERE id = ?')) {
      return messagesById.get(params[0]) || null;
    }

    if (normalized.includes('FROM outbox') && normalized.includes('client_message_id')) {
      return outboxByClientId.get(params[0]) || null;
    }

    const rows = await getAllSql(sql, params);
    return rows[0] || null;
  }

  async function withTransaction(fn) {
    return fn({
      runAsync: runSql,
      getAllAsync: getAllSql,
      getFirstAsync: getFirstSql,
      execAsync: async () => undefined,
    });
  }

  return {
    kind: 'memory',
    runSql,
    getAllSql,
    getFirstSql,
    withTransaction,
  };
}

async function createNativeBackend() {
  const SQLite = await import('expo-sqlite');
  const db = await SQLite.openDatabaseAsync('novachat.db');
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY NOT NULL,
      chat_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      client_message_id TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'text',
      text TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'sending',
      created_at TEXT NOT NULL,
      updated_at TEXT,
      deleted_at TEXT,
      metadata_json TEXT,
      UNIQUE(chat_id, sender_id, client_message_id)
    );
    CREATE INDEX IF NOT EXISTS idx_messages_chat_created
      ON messages(chat_id, created_at);
    CREATE TABLE IF NOT EXISTS outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_message_id TEXT NOT NULL UNIQUE,
      chat_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_outbox_status
      ON outbox(status, created_at);
  `);

  return {
    kind: 'sqlite',
    runSql: (sql, params = []) => db.runAsync(sql, params),
    getAllSql: (sql, params = []) => db.getAllAsync(sql, params),
    getFirstSql: (sql, params = []) => db.getFirstAsync(sql, params),
    withTransaction: async (fn) => {
      await db.execAsync('BEGIN');
      try {
        const result = await fn(db);
        await db.execAsync('COMMIT');
        return result;
      } catch (error) {
        await db.execAsync('ROLLBACK');
        throw error;
      }
    },
  };
}

async function getBackend() {
  if (!backendPromise) {
    backendPromise = (async () => {
      if (Platform.OS === 'web') {
        return createMemoryBackend();
      }
      try {
        return await createNativeBackend();
      } catch (error) {
        console.warn('[sqlite] native open failed — using memory store', error?.message);
        return createMemoryBackend();
      }
    })();
  }
  return backendPromise;
}

export async function runSql(sql, params = []) {
  const backend = await getBackend();
  return backend.runSql(sql, params);
}

export async function getAllSql(sql, params = []) {
  const backend = await getBackend();
  return backend.getAllSql(sql, params);
}

export async function getFirstSql(sql, params = []) {
  const backend = await getBackend();
  return backend.getFirstSql(sql, params);
}

export async function withTransaction(fn) {
  const backend = await getBackend();
  return backend.withTransaction(fn);
}

export async function getDatabase() {
  return getBackend();
}

export default {
  getDatabase,
  runSql,
  getAllSql,
  getFirstSql,
  withTransaction,
};
