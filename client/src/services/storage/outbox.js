import { getAllSql, getFirstSql, runSql } from './sqlite';

export async function enqueueOutbox({ clientMessageId, chatId, payload }) {
  const now = new Date().toISOString();
  await runSql(
    `INSERT INTO outbox (client_message_id, chat_id, payload_json, status, attempts, created_at, updated_at)
     VALUES (?, ?, ?, 'pending', 0, ?, ?)
     ON CONFLICT(client_message_id) DO UPDATE SET
       payload_json = excluded.payload_json,
       status = 'pending',
       updated_at = excluded.updated_at`,
    [clientMessageId, chatId, JSON.stringify(payload), now, now],
  );
}

export async function listPendingOutbox(limit = 20) {
  const rows = await getAllSql(
    `SELECT * FROM outbox
     WHERE status = 'pending'
     ORDER BY created_at ASC
     LIMIT ?`,
    [limit],
  );
  return rows.map((row) => ({
    id: row.id,
    clientMessageId: row.client_message_id,
    chatId: row.chat_id,
    payload: JSON.parse(row.payload_json),
    attempts: row.attempts,
  }));
}

export async function markOutboxSent(clientMessageId) {
  await runSql(
    `UPDATE outbox SET status = 'sent', updated_at = ? WHERE client_message_id = ?`,
    [new Date().toISOString(), clientMessageId],
  );
}

export async function markOutboxFailed(clientMessageId, errorMessage) {
  await runSql(
    `UPDATE outbox
     SET status = 'pending',
         attempts = attempts + 1,
         last_error = ?,
         updated_at = ?
     WHERE client_message_id = ?`,
    [String(errorMessage || '').slice(0, 300), new Date().toISOString(), clientMessageId],
  );
}

export async function getOutboxItem(clientMessageId) {
  const row = await getFirstSql(
    `SELECT * FROM outbox WHERE client_message_id = ? LIMIT 1`,
    [clientMessageId],
  );
  if (!row) return null;
  return {
    id: row.id,
    clientMessageId: row.client_message_id,
    chatId: row.chat_id,
    payload: JSON.parse(row.payload_json),
    status: row.status,
    attempts: row.attempts,
  };
}

export default {
  enqueueOutbox,
  listPendingOutbox,
  markOutboxSent,
  markOutboxFailed,
  getOutboxItem,
};
