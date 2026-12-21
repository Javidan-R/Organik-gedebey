'use client';

import { useCallback, useSyncExternalStore } from 'react';

const serverSnapshot = () => '';
const readSearch = () => window.location.search;
const searchChange = 'yaylaq:search-change';

function subscribeToSearch(change: () => void) {
  window.addEventListener('popstate', change);
  window.addEventListener(searchChange, change);
  return () => {
    window.removeEventListener('popstate', change);
    window.removeEventListener(searchChange, change);
  };
}

export function useBrowserSearch() {
  return useSyncExternalStore(subscribeToSearch, readSearch, serverSnapshot);
}

export function replaceBrowserSearch(url: URL) {
  window.history.replaceState(null, '', url);
  window.dispatchEvent(new Event(searchChange));
}

export function useStoredText(key: string) {
  const subscribe = useCallback((change: () => void) => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) change();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);
  const snapshot = useCallback(() => {
    try { return window.localStorage.getItem(key) ?? ''; }
    catch { return ''; }
  }, [key]);
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
