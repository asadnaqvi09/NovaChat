import { useEffect, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  setIncomingCall,
  setActiveCall,
  setCallStatus,
  clearCall,
  pushPeerSignal,
  setWebrtcReady,
} from '../store/slices/callSlice';
import { baseApi } from '../store/api/baseApi';
import {
  connectCallsSocket,
  disconnectCallsSocket,
  subscribeCallIncoming,
  subscribeCallAccept,
  subscribeCallOffer,
  subscribeCallAnswer,
  subscribeCallCandidate,
  subscribeCallEnd,
  joinCallRoom,
} from '../services/socket/callsSocket';
import { isWebrtcAvailable } from '../services/calls/webrtcAvailability';
import { stopAllCallMedia } from '../services/calls/stopAllCallMedia';
import { navigate } from '../app/navigation/navigationRef';

export function useCallBindings({ enabled = true } = {}) {
  const dispatch = useAppDispatch();
  const accessToken = useAppSelector((s) => s.auth.accessToken);
  const status = useAppSelector((s) => s.auth.status);
  const myUserId = useAppSelector((s) => s.auth.user?.id);
  const navigatingRef = useRef(false);

  useEffect(() => {
    dispatch(setWebrtcReady(isWebrtcAvailable()));
  }, [dispatch]);

  useEffect(() => {
    if (!enabled || status !== 'authenticated' || !accessToken) {
      disconnectCallsSocket();
      return undefined;
    }

    connectCallsSocket(accessToken);

    const unsubIncoming = subscribeCallIncoming((payload) => {
      const call = payload?.call;
      if (!call?.id) return;
      if (String(call.initiatorId) === String(myUserId)) return;

      dispatch(setIncomingCall(call));
      if (!navigatingRef.current) {
        navigatingRef.current = true;
        navigate('CallStack', {
          screen: 'IncomingCall',
          params: { callId: call.id },
        });
        setTimeout(() => {
          navigatingRef.current = false;
        }, 800);
      }
    });

    const unsubAccept = subscribeCallAccept((payload) => {
      if (!payload?.call) return;
      dispatch(setActiveCall(payload.call));
      dispatch(setCallStatus('connected'));
      joinCallRoom(payload.call.id).catch(() => {});
      dispatch(baseApi.util.invalidateTags([{ type: 'Calls', id: 'HISTORY' }]));
    });

    const unsubOffer = subscribeCallOffer((payload) => {
      dispatch(pushPeerSignal({ ...payload, kind: 'offer' }));
    });
    const unsubAnswer = subscribeCallAnswer((payload) => {
      dispatch(pushPeerSignal({ ...payload, kind: 'answer' }));
    });
    const unsubCandidate = subscribeCallCandidate((payload) => {
      dispatch(pushPeerSignal({ ...payload, kind: 'candidate' }));
    });

    const unsubEnd = subscribeCallEnd(() => {
      stopAllCallMedia().catch(() => {});
      dispatch(clearCall());
      dispatch(baseApi.util.invalidateTags([{ type: 'Calls', id: 'HISTORY' }]));
      navigate('HomeTabs', { screen: 'Calls' });
    });

    return () => {
      unsubIncoming();
      unsubAccept();
      unsubOffer();
      unsubAnswer();
      unsubCandidate();
      unsubEnd();
      disconnectCallsSocket();
    };
  }, [accessToken, dispatch, enabled, myUserId, status]);
}

export default useCallBindings;
