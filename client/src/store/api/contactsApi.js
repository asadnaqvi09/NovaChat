import { baseApi } from './baseApi';

export const contactsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    listContacts: build.query({
      query: (params = {}) => {
        const search = new URLSearchParams();
        if (params.favoritesOnly) search.set('favoritesOnly', 'true');
        const qs = search.toString();
        return qs ? `/contacts?${qs}` : '/contacts';
      },
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to load contacts',
          code: 'CONTACTS_LIST_FAILED',
        },
      providesTags: (result) =>
        result?.contacts
          ? [
              ...result.contacts.map((c) => ({ type: 'Contacts', id: c.id })),
              { type: 'Contacts', id: 'LIST' },
            ]
          : [{ type: 'Contacts', id: 'LIST' }],
    }),
    createContact: build.mutation({
      query: (body) => ({
        url: '/contacts',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to add contact',
          code: 'CONTACT_CREATE_FAILED',
        },
      invalidatesTags: [{ type: 'Contacts', id: 'LIST' }],
    }),
    syncContacts: build.mutation({
      query: (body) => ({
        url: '/contacts/sync',
        method: 'POST',
        body,
      }),
      transformResponse: (response) => response.data,
      transformErrorResponse: (response) =>
        response.data?.error || {
          message: 'Failed to sync contacts',
          code: 'CONTACTS_SYNC_FAILED',
        },
      invalidatesTags: [{ type: 'Contacts', id: 'LIST' }],
    }),
  }),
});

export const {
  useListContactsQuery,
  useLazyListContactsQuery,
  useCreateContactMutation,
  useSyncContactsMutation,
} = contactsApi;

export default contactsApi;
