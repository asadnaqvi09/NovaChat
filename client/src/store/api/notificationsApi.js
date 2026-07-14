import { baseApi } from './baseApi';

export const notificationsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    registerPushToken: build.mutation({
      query: (body) => ({
        url: '/notifications/token',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to register push token',
          code: 'PUSH_TOKEN_REGISTER_FAILED',
        },
    }),
    clearPushToken: build.mutation({
      query: () => ({
        url: '/notifications/token',
        method: 'DELETE',
      }),
      transformResponse: (response) => response.data,
    }),
    getNotificationPreferences: build.query({
      query: () => '/notifications/preferences',
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load notification preferences',
          code: 'PUSH_PREFS_LOAD_FAILED',
        },
      providesTags: [{ type: 'Notifications', id: 'PREFS' }],
    }),
    updateNotificationPreferences: build.mutation({
      query: (body) => ({
        url: '/notifications/preferences',
        method: 'PATCH',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to update notification preferences',
          code: 'PUSH_PREFS_FAILED',
        },
      invalidatesTags: [
        { type: 'Notifications', id: 'PREFS' },
        { type: 'User', id: 'ME' },
      ],
    }),
  }),
});

export const {
  useRegisterPushTokenMutation,
  useClearPushTokenMutation,
  useGetNotificationPreferencesQuery,
  useUpdateNotificationPreferencesMutation,
} = notificationsApi;

export default notificationsApi;
