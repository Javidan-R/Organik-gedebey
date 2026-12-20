'use client';

import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';

const changeEvent = 'yaylaq:local-storage';
const fallbackStorage = new Map<string, string | null>();
const serverSnapshot = () => null;

function getRawValue(key: string) {
  if (fallbackStorage.has(key)) return fallbackStorage.get(key) ?? null;
  try { return window.localStorage.getItem(key); } catch { return null; }
}

function decode<T>(raw: string | null, initialValue: T): T {
  if (raw === null) return initialValue;
  try { return JSON.parse(raw) as T; } catch { return initialValue; }
}

export function useLocalStorage<T>(key: string, initialValue: T): [T, (value: T | ((previous: T) => T)) => void] {
  const [initial, setInitial] = useState(() => ({ key, value: initialValue }));
  if (initial.key !== key) setInitial({ key, value: initialValue });
  const fallback = initial.key === key ? initial.value : initialValue;
  const subscribe = useCallback((onChange: () => void) => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== key) return;
      fallbackStorage.delete(key);
      onChange();
    };
    const onLocalWrite = (event: Event) => {
      if ((event as CustomEvent<string>).detail === key) onChange();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(changeEvent, onLocalWrite);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(changeEvent, onLocalWrite);
    };
  }, [key]);
  const snapshot = useCallback(() => getRawValue(key), [key]);
  const raw = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const value = useMemo(() => decode(raw, fallback), [raw, fallback]);
  const update = useCallback((next: T | ((previous: T) => T)) => {
    const resolved = typeof next === 'function' ? (next as (previous: T) => T)(decode(getRawValue(key), fallback)) : next;
    const serialized = JSON.stringify(resolved) ?? null;
    try {
      if (serialized === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, serialized);
      fallbackStorage.delete(key);
    } catch {
      fallbackStorage.set(key, serialized);
    }
    window.dispatchEvent(new CustomEvent(changeEvent, { detail: key }));
  }, [key, fallback]);
  return [value, update];
}
