import { useCallback, useEffect, useRef } from 'react';
import {
  emitTypingStart,
  emitTypingStop,
  isSocketConnected,
} from '../services/socket/socketManager';

const TYPING_DEBOUNCE_MS = 400;
const TYPING_IDLE_MS = 2500;
const TYPING_REFRESH_MS = 3500;

export function useTyping(chatId) {
  const isTypingRef = useRef(false);
  const debounceRef = useRef(null);
  const idleRef = useRef(null);
  const refreshRef = useRef(null);

  const stopTyping = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (idleRef.current) {
      clearTimeout(idleRef.current);
      idleRef.current = null;
    }
    if (refreshRef.current) {
      clearInterval(refreshRef.current);
      refreshRef.current = null;
    }
    if (!isTypingRef.current || !chatId) {
      isTypingRef.current = false;
      return;
    }
    isTypingRef.current = false;
    if (isSocketConnected()) {
      emitTypingStop(chatId);
    }
  }, [chatId]);

  const startTyping = useCallback(() => {
    if (!chatId || !isSocketConnected()) return;

    if (idleRef.current) clearTimeout(idleRef.current);
    idleRef.current = setTimeout(() => {
      stopTyping();
    }, TYPING_IDLE_MS);

    if (isTypingRef.current) return;

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (!isSocketConnected() || !chatId) return;
      isTypingRef.current = true;
      emitTypingStart(chatId);
      if (refreshRef.current) clearInterval(refreshRef.current);
      refreshRef.current = setInterval(() => {
        if (!isTypingRef.current || !isSocketConnected()) return;
        emitTypingStart(chatId);
      }, TYPING_REFRESH_MS);
    }, TYPING_DEBOUNCE_MS);
  }, [chatId, stopTyping]);

  useEffect(() => () => stopTyping(), [stopTyping]);

  return {
    startTyping,
    stopTyping,
    isTypingLocal: () => isTypingRef.current,
  };
}

export default useTyping;
