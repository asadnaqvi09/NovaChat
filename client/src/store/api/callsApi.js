import { baseApi } from './baseApi';

export const callsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getIceServers: build.query({
      query: () => '/calls/ice-servers',
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load ICE servers',
          code: 'ICE_SERVERS_FAILED',
        },
      providesTags: [{ type: 'Calls', id: 'ICE' }],
    }),
    listCallHistory: build.query({
      query: (params = {}) => {
        const limit = params.limit || 40;
        return `/calls/history?limit=${encodeURIComponent(limit)}`;
      },
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load call history',
          code: 'CALL_HISTORY_FAILED',
        },
      providesTags: [{ type: 'Calls', id: 'HISTORY' }],
    }),
    getCall: build.query({
      query: (callId) => `/calls/${callId}`,
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || { message: 'Failed to load call', code: 'CALL_LOAD_FAILED' },
      providesTags: (_r, _e, callId) => [{ type: 'Calls', id: callId }],
    }),
    createCall: build.mutation({
      query: (body) => ({
        url: '/calls',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || { message: 'Failed to start call', code: 'CALL_CREATE_FAILED' },
      invalidatesTags: [{ type: 'Calls', id: 'HISTORY' }],
    }),
    patchCall: build.mutation({
      query: ({ callId, ...body }) => ({
        url: `/calls/${callId}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || { message: 'Failed to update call', code: 'CALL_PATCH_FAILED' },
      invalidatesTags: (_r, _e, arg) => [
        { type: 'Calls', id: 'HISTORY' },
        { type: 'Calls', id: arg.callId },
      ],
    }),
  }),
});

export const {
  useGetIceServersQuery,
  useLazyGetIceServersQuery,
  useListCallHistoryQuery,
  useGetCallQuery,
  useCreateCallMutation,
  usePatchCallMutation,
} = callsApi;

export default callsApi;
