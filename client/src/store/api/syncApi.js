import { baseApi } from './baseApi';

export const syncApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSyncEvents: build.query({
      query: ({ since = 0, limit = 100 } = {}) =>
        `/sync?since=${encodeURIComponent(since)}&limit=${encodeURIComponent(limit)}`,
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load sync events',
          code: 'SYNC_LOAD_FAILED',
        },
      providesTags: [{ type: 'Sync', id: 'EVENTS' }],
    }),
    getSyncSeq: build.query({
      query: () => '/sync/seq',
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load sync seq',
          code: 'SYNC_SEQ_FAILED',
        },
      providesTags: [{ type: 'Sync', id: 'SEQ' }],
    }),
  }),
});

export const {
  useGetSyncEventsQuery,
  useLazyGetSyncEventsQuery,
  useGetSyncSeqQuery,
  useLazyGetSyncSeqQuery,
} = syncApi;

export default syncApi;
