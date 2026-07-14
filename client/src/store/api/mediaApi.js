import { baseApi } from './baseApi';

export const mediaApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    createMediaUploadUrl: build.mutation({
      query: (body) => ({
        url: '/media/upload-url',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Media upload is unavailable',
          code: 'MEDIA_UPLOAD_URL_FAILED',
        },
    }),
    confirmMedia: build.mutation({
      query: (body) => ({
        url: '/media/confirm',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to confirm media',
          code: 'MEDIA_CONFIRM_FAILED',
        },
    }),
    getMedia: build.query({
      query: (id) => `/media/${id}`,
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load media',
          code: 'MEDIA_GET_FAILED',
        },
    }),
  }),
});

export const {
  useCreateMediaUploadUrlMutation,
  useConfirmMediaMutation,
  useGetMediaQuery,
  useLazyGetMediaQuery,
} = mediaApi;

export default mediaApi;
