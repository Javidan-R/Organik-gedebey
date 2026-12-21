// src/components/Hydrations.tsx
// Store hydration component to ensure proper client-side state restoration

'use client';

import { useEffect } from 'react';
import { useApp, useHasHydrated } from '@/lib/store';

export function StoreHydration() {
  const hasHydrated = useHasHydrated();
  const markHydrated = useApp((state) => state.markHydrated);

  useEffect(() => {
    if (!hasHydrated) {
      markHydrated();
    }
  }, [hasHydrated, markHydrated]);

  return null;
}

export function withStoreHydration<P extends object>(
  Component: React.ComponentType<P>
) {
  return function HydratedComponent(props: P) {
    return (
      <>
        <StoreHydration />
        <Component {...props} />
      </>
    );
  };
}
