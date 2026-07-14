import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  onlineUsers: {},
  typingByChatId: {},
  recordingByChatId: {},
};

const presenceSlice = createSlice({
  name: 'presence',
  initialState,
  reducers: {
    setUserOnline(state, action) {
      const { userId, isOnline, lastSeenAt = null, lastSeenVisible = true } = action.payload;
      if (!userId) return;
      state.onlineUsers[String(userId)] = {
        isOnline: Boolean(isOnline),
        lastSeenAt: lastSeenAt || null,
        lastSeenVisible: lastSeenVisible !== false,
      };
    },
    hydratePresenceUsers(state, action) {
      const users = action.payload || [];
      users.forEach((user) => {
        if (!user?.userId && !user?.id) return;
        const userId = String(user.userId || user.id);
        const existing = state.onlineUsers[userId];
        if (existing && existing.isOnline) return;
        state.onlineUsers[userId] = {
          isOnline: Boolean(user.isOnline),
          lastSeenAt: user.lastSeenAt || null,
          lastSeenVisible: user.lastSeenVisible !== false,
        };
      });
    },
    setTyping(state, action) {
      const { chatId, userId, isTyping } = action.payload;
      if (!chatId || !userId) return;
      const cid = String(chatId);
      const uid = String(userId);
      if (!state.typingByChatId[cid]) state.typingByChatId[cid] = {};
      if (isTyping) state.typingByChatId[cid][uid] = Date.now();
      else delete state.typingByChatId[cid][uid];
      if (Object.keys(state.typingByChatId[cid] || {}).length === 0) {
        delete state.typingByChatId[cid];
      }
    },
    setRecording(state, action) {
      const { chatId, userId, isRecording } = action.payload;
      if (!chatId || !userId) return;
      const cid = String(chatId);
      const uid = String(userId);
      if (!state.recordingByChatId[cid]) state.recordingByChatId[cid] = {};
      if (isRecording) state.recordingByChatId[cid][uid] = Date.now();
      else delete state.recordingByChatId[cid][uid];
      if (Object.keys(state.recordingByChatId[cid] || {}).length === 0) {
        delete state.recordingByChatId[cid];
      }
    },
    clearChatIndicators(state, action) {
      const chatId = String(action.payload || '');
      if (!chatId) return;
      delete state.typingByChatId[chatId];
      delete state.recordingByChatId[chatId];
    },
    resetPresence() {
      return initialState;
    },
  },
});

export const {
  setUserOnline,
  hydratePresenceUsers,
  setTyping,
  setRecording,
  clearChatIndicators,
  resetPresence,
} = presenceSlice.actions;

export default presenceSlice.reducer;
