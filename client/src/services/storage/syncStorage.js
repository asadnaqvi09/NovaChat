import kvStorage from './kvStorage';

const LAST_SYNC_SEQ_KEY = 'novachat.lastSyncSeq';

async function getLastSyncSeq() {
  try {
    const raw = await kvStorage.getItem(LAST_SYNC_SEQ_KEY);
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) return 0;
    return Math.floor(value);
  } catch {
    return 0;
  }
}

async function setLastSyncSeq(seq) {
  try {
    const next = Math.max(0, Math.floor(Number(seq) || 0));
    await kvStorage.setItem(LAST_SYNC_SEQ_KEY, String(next));
    return next;
  } catch {
    return null;
  }
}

async function clearLastSyncSeq() {
  try {
    await kvStorage.deleteItem(LAST_SYNC_SEQ_KEY);
  } catch {
    /* ignore */
  }
}

export default {
  getLastSyncSeq,
  setLastSyncSeq,
  clearLastSyncSeq,
  LAST_SYNC_SEQ_KEY,
};
