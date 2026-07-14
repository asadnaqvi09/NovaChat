import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import uiReducer from './slices/uiSlice';
import presenceReducer from './slices/presenceSlice';
import callReducer from './slices/callSlice';
import { baseApi } from './api/baseApi';
import './api/authApi';
import './api/usersApi';
import './api/contactsApi';
import './api/chatsApi';
import './api/messagesApi';
import './api/mediaApi';
import './api/groupsApi';
import './api/statusApi';
import './api/syncApi';
import './api/callsApi';
import './api/keysApi';
import './api/notificationsApi';
import './api/searchApi';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    ui: uiReducer,
    presence: presenceReducer,
    call: callReducer,
    [baseApi.reducerPath]: baseApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false,
    }).concat(baseApi.middleware),
});
