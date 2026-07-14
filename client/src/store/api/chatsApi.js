import { baseApi } from './baseApi';

export const chatsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    listChats: build.query({
      query: (params = {}) => {
        const filter = params.filter || 'active';
        return `/chats?filter=${encodeURIComponent(filter)}`;
      },
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load chats',
          code: 'CHATS_LIST_FAILED',
        },
      providesTags: (result, _error, arg) => {
        const filter = arg?.filter || 'active';
        return result?.chats
          ? [
              ...result.chats.map((c) => ({ type: 'Chats', id: c.id })),
              { type: 'Chats', id: `LIST_${filter}` },
            ]
          : [{ type: 'Chats', id: `LIST_${filter}` }];
      },
    }),
    getChat: build.query({
      query: (chatId) => `/chats/${chatId}`,
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load chat',
          code: 'CHAT_LOAD_FAILED',
        },
      providesTags: (_result, _error, chatId) => [{ type: 'Chats', id: chatId }],
    }),
    createDirectChat: build.mutation({
      query: (body) => ({
        url: '/chats',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to create chat',
          code: 'CHAT_CREATE_FAILED',
        },
      invalidatesTags: [
        { type: 'Chats', id: 'LIST_active' },
        { type: 'Chats', id: 'LIST_archived' },
      ],
    }),
    pinChat: build.mutation({
      query: (chatId) => ({
        url: `/chats/${chatId}/pin`,
        method: 'PATCH',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || { message: 'Failed to pin chat', code: 'CHAT_PIN_FAILED' },
      invalidatesTags: [
        { type: 'Chats', id: 'LIST_active' },
        { type: 'Chats', id: 'LIST_archived' },
      ],
    }),
    unpinChat: build.mutation({
      query: (chatId) => ({
        url: `/chats/${chatId}/unpin`,
        method: 'PATCH',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to unpin chat',
          code: 'CHAT_UNPIN_FAILED',
        },
      invalidatesTags: [
        { type: 'Chats', id: 'LIST_active' },
        { type: 'Chats', id: 'LIST_archived' },
      ],
    }),
    archiveChat: build.mutation({
      query: (chatId) => ({
        url: `/chats/${chatId}/archive`,
        method: 'PATCH',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to archive chat',
          code: 'CHAT_ARCHIVE_FAILED',
        },
      invalidatesTags: [
        { type: 'Chats', id: 'LIST_active' },
        { type: 'Chats', id: 'LIST_archived' },
      ],
    }),
    unarchiveChat: build.mutation({
      query: (chatId) => ({
        url: `/chats/${chatId}/unarchive`,
        method: 'PATCH',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to unarchive chat',
          code: 'CHAT_UNARCHIVE_FAILED',
        },
      invalidatesTags: [
        { type: 'Chats', id: 'LIST_active' },
        { type: 'Chats', id: 'LIST_archived' },
      ],
    }),
    muteChat: build.mutation({
      query: ({ chatId, ...body }) => ({
        url: `/chats/${chatId}/mute`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to mute chat',
          code: 'CHAT_MUTE_FAILED',
        },
      invalidatesTags: [
        { type: 'Chats', id: 'LIST_active' },
        { type: 'Chats', id: 'LIST_archived' },
      ],
    }),
    unmuteChat: build.mutation({
      query: (chatId) => ({
        url: `/chats/${chatId}/unmute`,
        method: 'PATCH',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to unmute chat',
          code: 'CHAT_UNMUTE_FAILED',
        },
      invalidatesTags: [
        { type: 'Chats', id: 'LIST_active' },
        { type: 'Chats', id: 'LIST_archived' },
      ],
    }),
  }),
});

export const {
  useListChatsQuery,
  useGetChatQuery,
  useLazyGetChatQuery,
  useCreateDirectChatMutation,
  usePinChatMutation,
  useUnpinChatMutation,
  useArchiveChatMutation,
  useUnarchiveChatMutation,
  useMuteChatMutation,
  useUnmuteChatMutation,
} = chatsApi;

export default chatsApi;
