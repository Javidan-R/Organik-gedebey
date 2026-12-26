import type { PersistStorage, StorageValue } from 'zustand/middleware';

/** Persist only changed snapshots; avoid serializing the whole cart on unrelated state updates. */
export function createStoreStorage<T>(): PersistStorage<T> {
  let last: { name: string; value: StorageValue<T> } | undefined;
  return {
    getItem(name) {
      if (typeof window === 'undefined') return null;
      try {
        last = undefined;
        const raw = window.localStorage.getItem(name);
        return raw ? JSON.parse(raw) as StorageValue<T> : null;
      } catch {
        return null;
      }
    },
    setItem(name, value) {
      if (typeof window === 'undefined' || (last?.name === name && last.value.state === value.state && last.value.version === value.version)) return;
      try {
        window.localStorage.setItem(name, JSON.stringify(value));
        last = { name, value };
      } catch {
        // The live cart remains usable if storage is blocked or full.
        last = undefined;
      }
    },
    removeItem(name) {
      last = undefined;
      if (typeof window === 'undefined') return;
      try { window.localStorage.removeItem(name); } catch { /* Storage is unavailable. */ }
    },
  };
}
