import { baseApi } from './baseApi';

export const statusApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getStatusFeed: build.query({
      query: () => '/status/feed',
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load status feed',
          code: 'STATUS_FEED_FAILED',
        },
      providesTags: [{ type: 'Status', id: 'FEED' }],
    }),
    getUserStatuses: build.query({
      query: (userId) => `/status/user/${userId}`,
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load status',
          code: 'STATUS_USER_FAILED',
        },
      providesTags: (_result, _error, userId) => [{ type: 'Status', id: userId }],
    }),
    createStatus: build.mutation({
      query: (body) => ({
        url: '/status',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to create status',
          code: 'STATUS_CREATE_FAILED',
        },
      invalidatesTags: [{ type: 'Status', id: 'FEED' }],
    }),
    deleteStatus: build.mutation({
      query: (statusId) => ({
        url: `/status/${statusId}`,
        method: 'DELETE',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to delete status',
          code: 'STATUS_DELETE_FAILED',
        },
      invalidatesTags: [{ type: 'Status', id: 'FEED' }],
    }),
    markStatusViewed: build.mutation({
      query: (statusId) => ({
        url: `/status/${statusId}/view`,
        method: 'POST',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to mark status viewed',
          code: 'STATUS_VIEW_FAILED',
        },
      invalidatesTags: [{ type: 'Status', id: 'FEED' }],
    }),
    getStatusViews: build.query({
      query: (statusId) => `/status/${statusId}/views`,
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load viewers',
          code: 'STATUS_VIEWS_FAILED',
        },
      providesTags: (_result, _error, statusId) => [
        { type: 'Status', id: `VIEWS_${statusId}` },
      ],
    }),
  }),
});

export const {
  useGetStatusFeedQuery,
  useGetUserStatusesQuery,
  useLazyGetUserStatusesQuery,
  useCreateStatusMutation,
  useDeleteStatusMutation,
  useMarkStatusViewedMutation,
  useGetStatusViewsQuery,
  useLazyGetStatusViewsQuery,
} = statusApi;

export default statusApi;
