import { baseApi } from './baseApi';

export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    requestOtp: build.mutation({
      query: (body) => ({
        url: '/auth/otp/request',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || { message: 'Failed to request OTP', code: 'OTP_REQUEST_FAILED' },
    }),
    verifyOtp: build.mutation({
      query: (body) => ({
        url: '/auth/otp/verify',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || { message: 'Failed to verify OTP', code: 'OTP_VERIFY_FAILED' },
    }),
    refreshToken: build.mutation({
      query: (body) => ({
        url: '/auth/token/refresh',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
    }),
    listSessions: build.query({
      query: () => '/auth/sessions',
      transformResponse: (response) => response.data,
      providesTags: ['Sessions'],
    }),
    revokeSession: build.mutation({
      query: (deviceId) => ({
        url: `/auth/sessions/${deviceId}`,
        method: 'DELETE',
      }),
      transformResponse: (response) => response.data,
      invalidatesTags: ['Sessions'],
    }),
    completeOnboardingProfile: build.mutation({
      query: (body) => ({
        url: '/auth/onboarding/profile',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to save profile',
          code: 'PROFILE_SETUP_FAILED',
        },
    }),
  }),
});

export const {
  useRequestOtpMutation,
  useVerifyOtpMutation,
  useRefreshTokenMutation,
  useListSessionsQuery,
  useRevokeSessionMutation,
  useCompleteOnboardingProfileMutation,
} = authApi;

export default authApi;
