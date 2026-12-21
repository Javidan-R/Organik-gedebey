'use client';

import { MOBILE_BREAKPOINT } from '@/const';
import { useCallback, useSyncExternalStore } from 'react';

const getServerSnapshot = () => false;

export function useBelowBreakpoint(breakpoint: number): boolean {
  const query = `(max-width: ${breakpoint - 1}px)`;
  const subscribe = useCallback((onChange: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  const snapshot = useCallback(() => window.matchMedia(query).matches, [query]);
  return useSyncExternalStore(subscribe, snapshot, getServerSnapshot);
}

export function useIsMobile(_debounceMs = 150): boolean {
  void _debounceMs;
  return useBelowBreakpoint(MOBILE_BREAKPOINT);
}
