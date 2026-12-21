'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/lib/auth-store';

/** Validate cookies at startup and remove personal query data when identity changes. */
export function SessionSync() {
  const queryClient = useQueryClient();
  const userId = useAuthStore(state => state.user?.id ?? null);
  const previousId = useRef(userId);
  useEffect(() => {
    if (previousId.current !== userId) {
      void queryClient.cancelQueries({ predicate: query => !['catalog', 'categories'].includes(String(query.queryKey[0])) });
      queryClient.removeQueries({ predicate: query => !['catalog', 'categories'].includes(String(query.queryKey[0])) });
      previousId.current = userId;
    }
  }, [queryClient, userId]);
  useEffect(() => {
    const check = () => { void useAuthStore.getState().fetchMe(); };
    check();
    let lastCheck = Date.now();
    const refresh = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck > 60_000) {
        lastCheck = Date.now(); check();
      }
    };
    // Storage event synchronizes logout/login between tabs without storing identity.
    const storage = (event: StorageEvent) => { if (event.key === 'og-session-change') check(); };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('storage', storage);
    const unsubscribe = useAuthStore.subscribe((state, previous) => {
      if (state.user?.id !== previous.user?.id) {
        try { localStorage.setItem('og-session-change', String(Date.now())); } catch { /* storage may be disabled */ }
      }
    });
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('storage', storage);
      unsubscribe();
    };
  }, []);
  return null;
}
