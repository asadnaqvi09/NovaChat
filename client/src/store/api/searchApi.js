import { baseApi } from './baseApi';

export const searchApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    search: build.query({
      query: ({ q, limit = 20 } = {}) => {
        const params = new URLSearchParams();
        params.set('q', q);
        if (limit) params.set('limit', String(limit));
        return `/search?${params.toString()}`;
      },
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to search',
          code: 'SEARCH_FAILED',
        },
      providesTags: [{ type: 'Search', id: 'RESULTS' }],
    }),
  }),
});

export const { useSearchQuery, useLazySearchQuery } = searchApi;

export default searchApi;
