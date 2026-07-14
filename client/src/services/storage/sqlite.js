import * as SQLite from 'expo-sqlite';

let dbPromise = null;

async function getDatabase() {
  if (!dbPromise) {
    dbPromise = (async () => {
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
      return db;
    })();
  }
  return dbPromise;
}

export async function runSql(sql, params = []) {
  const db = await getDatabase();
  return db.runAsync(sql, params);
}

export async function getAllSql(sql, params = []) {
  const db = await getDatabase();
  return db.getAllAsync(sql, params);
}

export async function getFirstSql(sql, params = []) {
  const db = await getDatabase();
  return db.getFirstAsync(sql, params);
}

export async function withTransaction(fn) {
  const db = await getDatabase();
  await db.execAsync('BEGIN');
  try {
    const result = await fn(db);
    await db.execAsync('COMMIT');
    return result;
  } catch (error) {
    await db.execAsync('ROLLBACK');
    throw error;
  }
}

export default {
  getDatabase,
  runSql,
  getAllSql,
  getFirstSql,
  withTransaction,
};
