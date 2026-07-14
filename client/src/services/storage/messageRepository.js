import { getAllSql, getFirstSql, runSql } from './sqlite';

function mapRow(row) {
  if (!row) return null;
  let metadata = {};
  try {
    metadata = row.metadata_json ? JSON.parse(row.metadata_json) : {};
  } catch {
    metadata = {};
  }
  return {
    id: row.id,
    chatId: row.chat_id,
    senderId: row.sender_id,
    clientMessageId: row.client_message_id,
    type: row.type,
    text: row.text || '',
    status: row.status || 'sent',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    metadata,
  };
}

export async function upsertMessage(message) {
  const id = message.id || `local_${message.clientMessageId}`;
  await runSql(
    `INSERT INTO messages (
      id, chat_id, sender_id, client_message_id, type, text, status,
      created_at, updated_at, deleted_at, metadata_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(chat_id, sender_id, client_message_id) DO UPDATE SET
      id = excluded.id,
      text = excluded.text,
      status = excluded.status,
      updated_at = excluded.updated_at,
      deleted_at = excluded.deleted_at,
      metadata_json = excluded.metadata_json
    `,
    [
      id,
      message.chatId,
      message.senderId,
      message.clientMessageId,
      message.type || 'text',
      message.text || message.plaintextPreview || '',
      message.status || 'sent',
      message.createdAt || new Date().toISOString(),
      message.updatedAt || new Date().toISOString(),
      message.deletedAt || null,
      JSON.stringify(message.metadata || {}),
    ],
  );
  return getMessageByClientId(message.chatId, message.senderId, message.clientMessageId);
}

export async function getMessageByClientId(chatId, senderId, clientMessageId) {
  const row = await getFirstSql(
    `SELECT * FROM messages
     WHERE chat_id = ? AND sender_id = ? AND client_message_id = ?
     LIMIT 1`,
    [chatId, senderId, clientMessageId],
  );
  return mapRow(row);
}

export async function getMessageById(id) {
  const row = await getFirstSql(`SELECT * FROM messages WHERE id = ? LIMIT 1`, [id]);
  return mapRow(row);
}

export async function listMessagesForChat(chatId, { limit = 80 } = {}) {
  const rows = await getAllSql(
    `SELECT * FROM messages
     WHERE chat_id = ? AND deleted_at IS NULL
     ORDER BY created_at ASC
     LIMIT ?`,
    [chatId, limit],
  );
  return rows.map(mapRow);
}

export async function updateMessageStatus(idOrClientId, status) {
  await runSql(
    `UPDATE messages
     SET status = ?, updated_at = ?
     WHERE id = ? OR client_message_id = ?`,
    [status, new Date().toISOString(), idOrClientId, idOrClientId],
  );
}

export async function replaceLocalWithServer(message) {
  if (message.clientMessageId) {
    await runSql(
      `DELETE FROM messages
       WHERE chat_id = ? AND client_message_id = ? AND id LIKE 'local_%'`,
      [message.chatId, message.clientMessageId],
    );
  }
  return upsertMessage(message);
}

export async function searchMessagesLocal(query, { limit = 30 } = {}) {
  const trimmed = String(query || '').trim();
  if (!trimmed) return [];

  const rows = await getAllSql(
    `SELECT * FROM messages
     WHERE deleted_at IS NULL
       AND type = 'text'
       AND text LIKE ?
     ORDER BY created_at DESC
     LIMIT ?`,
    [`%${trimmed}%`, limit],
  );
  return rows.map(mapRow);
}

export default {
  upsertMessage,
  getMessageByClientId,
  getMessageById,
  listMessagesForChat,
  updateMessageStatus,
  replaceLocalWithServer,
  searchMessagesLocal,
};
