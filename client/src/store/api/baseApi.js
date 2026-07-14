import { createApi } from '@reduxjs/toolkit/query/react';
import { fetchBaseQuery } from '@reduxjs/toolkit/query';
import { API_BASE_URL } from '../../constants/config';
import { setCredentials, clearAuth } from '../slices/authSlice';
import secureStorage from '../../services/storage/secureStorage';

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  prepareHeaders: (headers, { getState }) => {
    const token = getState()?.auth?.accessToken;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    headers.set('Content-Type', 'application/json');
    return headers;
  },
});

async function baseQueryWithReauth(args, api, extraOptions) {
  let result = await rawBaseQuery(args, api, extraOptions);

  if (result?.error?.status === 401) {
    const refreshToken = api.getState()?.auth?.refreshToken;
    if (!refreshToken) {
      api.dispatch(clearAuth());
      await secureStorage.clearSession();
      return result;
    }

    const refreshResult = await rawBaseQuery(
      {
        url: '/auth/token/refresh',
        method: 'POST',
        body: { refreshToken },
      },
      api,
      extraOptions,
    );

    if (refreshResult?.data?.success && refreshResult.data.data) {
      const data = refreshResult.data.data;
      api.dispatch(
        setCredentials({
          user: data.user,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          deviceId: data.deviceId,
          needsProfileSetup: data.needsProfileSetup,
        }),
      );
      await secureStorage.saveSession({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        deviceId: data.deviceId,
        user: data.user,
      });
      result = await rawBaseQuery(args, api, extraOptions);
    } else {
      api.dispatch(clearAuth());
      await secureStorage.clearSession();
    }
  }

  return result;
}

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: ['User', 'Sessions', 'Contacts', 'Chats', 'Messages', 'Groups', 'Status', 'Calls', 'Sync', 'Keys', 'Notifications', 'Search'],
  endpoints: () => ({}),
});
