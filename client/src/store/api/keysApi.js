import { baseApi } from './baseApi';

export const keysApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    uploadKeyBundle: build.mutation({
      query: (body) => ({
        url: '/keys/bundle',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to upload key bundle',
          code: 'KEY_UPLOAD_FAILED',
        },
      invalidatesTags: [{ type: 'Keys', id: 'OWN' }],
    }),
    getOwnKeyBundle: build.query({
      query: () => '/keys/bundle',
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load key bundle',
          code: 'KEY_BUNDLE_LOAD_FAILED',
        },
      providesTags: [{ type: 'Keys', id: 'OWN' }],
    }),
    topUpPreKeys: build.mutation({
      query: (body) => ({
        url: '/keys/prekeys',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to top up pre-keys',
          code: 'PREKEY_TOPUP_FAILED',
        },
      invalidatesTags: [{ type: 'Keys', id: 'OWN' }],
    }),
    getUserKeyBundles: build.query({
      query: ({ userId, deviceId, consume = true }) => {
        const params = new URLSearchParams();
        if (deviceId) params.set('deviceId', deviceId);
        params.set('consume', String(consume));
        const qs = params.toString();
        return `/keys/users/${userId}${qs ? `?${qs}` : ''}`;
      },
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to fetch peer key bundles',
          code: 'KEY_BUNDLE_FETCH_FAILED',
        },
    }),
  }),
});

export const {
  useUploadKeyBundleMutation,
  useGetOwnKeyBundleQuery,
  useLazyGetOwnKeyBundleQuery,
  useTopUpPreKeysMutation,
  useGetUserKeyBundlesQuery,
  useLazyGetUserKeyBundlesQuery,
} = keysApi;

export default keysApi;
