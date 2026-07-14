import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  status: 'loading',
  user: null,
  accessToken: null,
  refreshToken: null,
  deviceId: null,
  needsProfileSetup: false,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(state, action) {
      const { user, accessToken, refreshToken, deviceId, needsProfileSetup } = action.payload;
      if (user !== undefined) state.user = user;
      if (accessToken !== undefined) state.accessToken = accessToken;
      if (refreshToken !== undefined) state.refreshToken = refreshToken;
      if (deviceId !== undefined) state.deviceId = deviceId;
      if (needsProfileSetup !== undefined) {
        state.needsProfileSetup = needsProfileSetup;
      }
      state.status = 'authenticated';
    },
    setUser(state, action) {
      state.user = action.payload;
      if (action.payload?.onboardingCompletedAt && action.payload?.displayName) {
        state.needsProfileSetup = false;
      }
    },
    setAuthStatus(state, action) {
      state.status = action.payload;
    },
    setNeedsProfileSetup(state, action) {
      state.needsProfileSetup = Boolean(action.payload);
    },
    clearAuth(state) {
      state.status = 'unauthenticated';
      state.user = null;
      state.accessToken = null;
      state.refreshToken = null;
      state.deviceId = null;
      state.needsProfileSetup = false;
    },
  },
});

export const {
  setCredentials,
  setUser,
  setAuthStatus,
  setNeedsProfileSetup,
  clearAuth,
} = authSlice.actions;

export default authSlice.reducer;
