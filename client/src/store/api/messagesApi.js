import { baseApi } from './baseApi';

export const messagesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    listMessages: build.query({
      query: ({ chatId, before, limit = 40 }) => {
        const params = new URLSearchParams();
        if (before) params.set('before', before);
        if (limit) params.set('limit', String(limit));
        const qs = params.toString();
        return `/chats/${chatId}/messages${qs ? `?${qs}` : ''}`;
      },
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load messages',
          code: 'MESSAGES_LIST_FAILED',
        },
      providesTags: (_result, _error, arg) => [{ type: 'Messages', id: arg.chatId }],
    }),
    sendMessageRest: build.mutation({
      query: ({ chatId, ...body }) => ({
        url: `/chats/${chatId}/messages`,
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to send message',
          code: 'MESSAGE_SEND_FAILED',
        },
      invalidatesTags: (_result, _error, arg) => [
        { type: 'Messages', id: arg.chatId },
        { type: 'Chats', id: 'LIST_active' },
      ],
    }),
    markDelivered: build.mutation({
      query: (body) => ({
        url: '/messages/delivered',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to mark delivered',
          code: 'MESSAGE_DELIVERED_FAILED',
        },
    }),
    markSeen: build.mutation({
      query: (body) => ({
        url: '/messages/seen',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to mark seen',
          code: 'MESSAGE_SEEN_FAILED',
        },
      invalidatesTags: () => [{ type: 'Chats', id: 'LIST_active' }],
    }),
    addReaction: build.mutation({
      query: ({ messageId, emoji }) => ({
        url: `/messages/${messageId}/reactions`,
        method: 'POST',
        body: { emoji },
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || { message: 'Failed to react', code: 'REACTION_ADD_FAILED' },
    }),
    removeReaction: build.mutation({
      query: (messageId) => ({
        url: `/messages/${messageId}/reactions`,
        method: 'DELETE',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to remove reaction',
          code: 'REACTION_REMOVE_FAILED',
        },
    }),
    starMessage: build.mutation({
      query: (messageId) => ({
        url: `/messages/${messageId}/star`,
        method: 'POST',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || { message: 'Failed to star', code: 'MESSAGE_STAR_FAILED' },
      invalidatesTags: [{ type: 'Messages', id: 'STARRED' }],
    }),
    unstarMessage: build.mutation({
      query: (messageId) => ({
        url: `/messages/${messageId}/star`,
        method: 'DELETE',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || { message: 'Failed to unstar', code: 'MESSAGE_UNSTAR_FAILED' },
      invalidatesTags: [{ type: 'Messages', id: 'STARRED' }],
    }),
    listStarredMessages: build.query({
      query: () => '/messages/starred',
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load starred',
          code: 'STARRED_LIST_FAILED',
        },
      providesTags: [{ type: 'Messages', id: 'STARRED' }],
    }),
    forwardMessage: build.mutation({
      query: ({ messageId, toChatIds }) => ({
        url: `/messages/${messageId}/forward`,
        method: 'POST',
        body: { toChatIds },
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to forward',
          code: 'MESSAGE_FORWARD_FAILED',
        },
      invalidatesTags: [{ type: 'Chats', id: 'LIST_active' }],
    }),
    deleteMessage: build.mutation({
      query: ({ messageId, scope = 'me' }) => ({
        url: `/messages/${messageId}?scope=${encodeURIComponent(scope)}`,
        method: 'DELETE',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to delete',
          code: 'MESSAGE_DELETE_FAILED',
        },
    }),
  }),
});

export const {
  useListMessagesQuery,
  useLazyListMessagesQuery,
  useSendMessageRestMutation,
  useMarkDeliveredMutation,
  useMarkSeenMutation,
  useAddReactionMutation,
  useRemoveReactionMutation,
  useStarMessageMutation,
  useUnstarMessageMutation,
  useListStarredMessagesQuery,
  useForwardMessageMutation,
  useDeleteMessageMutation,
} = messagesApi;

export default messagesApi;
