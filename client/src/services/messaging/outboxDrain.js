import {
  isSocketConnected,
  sendMessageSocket,
} from '../socket/socketManager';
import {
  listPendingOutbox,
  markOutboxFailed,
  markOutboxSent,
} from '../storage/outbox';
import { replaceLocalWithServer } from '../storage/messageRepository';

let draining = false;

export async function drainOutbox() {
  if (draining || !isSocketConnected()) return { sent: 0 };
  draining = true;
  let sent = 0;

  try {
    const pending = await listPendingOutbox(25);
    for (const item of pending) {
      try {
        const response = await sendMessageSocket(item.payload);
        if (!response?.success) {
          await markOutboxFailed(item.clientMessageId, response?.error?.message);
          continue;
        }
        await replaceLocalWithServer(response.data.message);
        await markOutboxSent(item.clientMessageId);
        sent += 1;
      } catch (error) {
        await markOutboxFailed(item.clientMessageId, error.message);
      }
    }
  } finally {
    draining = false;
  }

  return { sent };
}

export default { drainOutbox };
