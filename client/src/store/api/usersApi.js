import { baseApi } from './baseApi';

export const usersApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getMe: build.query({
      query: () => '/users/me',
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || { message: 'Failed to load profile', code: 'PROFILE_LOAD_FAILED' },
      providesTags: ['User'],
    }),
    updateMe: build.mutation({
      query: (body) => ({
        url: '/users/me',
        method: 'PATCH',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || { message: 'Failed to update profile', code: 'PROFILE_UPDATE_FAILED' },
      invalidatesTags: ['User'],
    }),
    createAvatarUploadUrl: build.mutation({
      query: () => ({
        url: '/users/me/avatar',
        method: 'POST',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Avatar upload is unavailable',
          code: 'AVATAR_UPLOAD_URL_FAILED',
        },
    }),
    confirmAvatar: build.mutation({
      query: (body) => ({
        url: '/users/me/avatar/confirm',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || { message: 'Failed to save avatar', code: 'AVATAR_CONFIRM_FAILED' },
      invalidatesTags: ['User'],
    }),
    getPublicProfile: build.query({
      query: (id) => `/users/${id}`,
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load profile',
          code: 'PUBLIC_PROFILE_FAILED',
        },
    }),
  }),
});

export const {
  useGetMeQuery,
  useLazyGetMeQuery,
  useUpdateMeMutation,
  useCreateAvatarUploadUrlMutation,
  useConfirmAvatarMutation,
  useGetPublicProfileQuery,
} = usersApi;

export default usersApi;
