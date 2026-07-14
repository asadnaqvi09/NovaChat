import { useEffect } from 'react';
import { baseApi } from '../store/api/baseApi';
import { useAppDispatch } from '../store/hooks';
import {
  subscribeGroupMemberAdded,
  subscribeGroupMemberRemoved,
  subscribeGroupUpdated,
} from '../services/socket/socketManager';

export function useGroupSocketBindings({ enabled = true } = {}) {
  const dispatch = useAppDispatch();

  useEffect(() => {
    if (!enabled) return undefined;

    function invalidateGroup(chatId) {
      if (!chatId) return;
      dispatch(
        baseApi.util.invalidateTags([
          { type: 'Groups', id: chatId },
          { type: 'Chats', id: chatId },
          { type: 'Chats', id: 'LIST_active' },
          { type: 'Chats', id: 'LIST_archived' },
          { type: 'Messages', id: chatId },
        ]),
      );
    }

    const unsubAdded = subscribeGroupMemberAdded((payload) => {
      invalidateGroup(payload?.chatId);
    });
    const unsubUpdated = subscribeGroupUpdated((payload) => {
      invalidateGroup(payload?.chatId);
    });
    const unsubRemoved = subscribeGroupMemberRemoved((payload) => {
      invalidateGroup(payload?.chatId);
    });

    return () => {
      unsubAdded();
      unsubUpdated();
      unsubRemoved();
    };
  }, [dispatch, enabled]);
}

export default useGroupSocketBindings;
