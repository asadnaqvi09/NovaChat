import { baseApi } from './baseApi';

export const groupsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    createGroup: build.mutation({
      query: (body) => ({
        url: '/groups',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to create group',
          code: 'GROUP_CREATE_FAILED',
        },
      invalidatesTags: [
        { type: 'Chats', id: 'LIST_active' },
        { type: 'Chats', id: 'LIST_archived' },
        { type: 'Groups', id: 'LIST' },
      ],
    }),
    getGroup: build.query({
      query: (chatId) => `/groups/${chatId}`,
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load group',
          code: 'GROUP_LOAD_FAILED',
        },
      providesTags: (_result, _error, chatId) => [
        { type: 'Groups', id: chatId },
        { type: 'Chats', id: chatId },
      ],
    }),
    patchGroup: build.mutation({
      query: ({ chatId, ...body }) => ({
        url: `/groups/${chatId}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to update group',
          code: 'GROUP_UPDATE_FAILED',
        },
      invalidatesTags: (_result, _error, arg) => [
        { type: 'Groups', id: arg.chatId },
        { type: 'Chats', id: arg.chatId },
        { type: 'Chats', id: 'LIST_active' },
      ],
    }),
    addGroupMembers: build.mutation({
      query: ({ chatId, userIds }) => ({
        url: `/groups/${chatId}/members`,
        method: 'POST',
        body: { userIds },
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to add members',
          code: 'GROUP_ADD_MEMBERS_FAILED',
        },
      invalidatesTags: (_result, _error, arg) => [
        { type: 'Groups', id: arg.chatId },
        { type: 'Chats', id: arg.chatId },
        { type: 'Chats', id: 'LIST_active' },
      ],
    }),
    removeGroupMember: build.mutation({
      query: ({ chatId, userId }) => ({
        url: `/groups/${chatId}/members/${userId}`,
        method: 'DELETE',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to remove member',
          code: 'GROUP_REMOVE_MEMBER_FAILED',
        },
      invalidatesTags: (_result, _error, arg) => [
        { type: 'Groups', id: arg.chatId },
        { type: 'Chats', id: arg.chatId },
        { type: 'Chats', id: 'LIST_active' },
      ],
    }),
    leaveGroup: build.mutation({
      query: (chatId) => ({
        url: `/groups/${chatId}/leave`,
        method: 'POST',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to leave group',
          code: 'GROUP_LEAVE_FAILED',
        },
      invalidatesTags: (_result, _error, chatId) => [
        { type: 'Groups', id: chatId },
        { type: 'Chats', id: chatId },
        { type: 'Chats', id: 'LIST_active' },
        { type: 'Chats', id: 'LIST_archived' },
      ],
    }),
    promoteGroupMember: build.mutation({
      query: ({ chatId, userId }) => ({
        url: `/groups/${chatId}/members/${userId}/promote`,
        method: 'POST',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to promote member',
          code: 'GROUP_PROMOTE_FAILED',
        },
      invalidatesTags: (_result, _error, arg) => [{ type: 'Groups', id: arg.chatId }],
    }),
    demoteGroupMember: build.mutation({
      query: ({ chatId, userId }) => ({
        url: `/groups/${chatId}/members/${userId}/demote`,
        method: 'POST',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to demote member',
          code: 'GROUP_DEMOTE_FAILED',
        },
      invalidatesTags: (_result, _error, arg) => [{ type: 'Groups', id: arg.chatId }],
    }),
    createGroupInviteLink: build.mutation({
      query: (chatId) => ({
        url: `/groups/${chatId}/invite-link`,
        method: 'POST',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to create invite link',
          code: 'INVITE_LINK_FAILED',
        },
    }),
    joinGroupByCode: build.mutation({
      query: (code) => ({
        url: `/groups/join/${code}`,
        method: 'POST',
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to join group',
          code: 'GROUP_JOIN_FAILED',
        },
      invalidatesTags: [
        { type: 'Chats', id: 'LIST_active' },
        { type: 'Groups', id: 'LIST' },
      ],
    }),
  }),
});

export const {
  useCreateGroupMutation,
  useGetGroupQuery,
  useLazyGetGroupQuery,
  usePatchGroupMutation,
  useAddGroupMembersMutation,
  useRemoveGroupMemberMutation,
  useLeaveGroupMutation,
  usePromoteGroupMemberMutation,
  useDemoteGroupMemberMutation,
  useCreateGroupInviteLinkMutation,
  useJoinGroupByCodeMutation,
} = groupsApi;

export default groupsApi;
