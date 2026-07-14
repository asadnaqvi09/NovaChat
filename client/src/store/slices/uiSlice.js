import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  themeMode: 'system', // light | dark | system
  activeBottomSheet: null,
  isComposerExpanded: false,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setThemeMode(state, action) {
      state.themeMode = action.payload;
    },
    openBottomSheet(state, action) {
      state.activeBottomSheet = action.payload;
    },
    closeBottomSheet(state) {
      state.activeBottomSheet = null;
    },
  },
});

export const { setThemeMode, openBottomSheet, closeBottomSheet } = uiSlice.actions;
export default uiSlice.reducer;
