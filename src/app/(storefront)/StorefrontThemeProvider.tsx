'use client';

import { usePathname } from 'next/navigation';
import { StoreRehydrator } from '@/components/StoreRehydrator';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useApp } from '@/lib/store';
import { resolveStorefrontAppearance, type StorefrontAppearance } from '@/lib/storefront/appearance';

export function StorefrontThemeProvider({ children, appearance }: { children: React.ReactNode; appearance?: StorefrontAppearance }) {
  const [liveAppearance, setLiveAppearance] = useState<StorefrontAppearance>();
  const pathname = usePathname();
  const fetchInitialData = useApp(state => state.fetchInitialData);
  const _hasHydrated = useApp(state => state._hasHydrated);
  const theme = resolveStorefrontAppearance(liveAppearance ?? appearance);

  // These legacy screens still read product data from the shared store.
  const needsLegacyCatalog = /^\/(?:cart|baskets)(?:\/|$)/.test(pathname) && pathname !== '/baskets/build';
  const lastCatalogRequest = useRef(0);
  useEffect(() => {
    if (!_hasHydrated || !needsLegacyCatalog || Date.now() - lastCatalogRequest.current < 30_000) return;
    lastCatalogRequest.current = Date.now();
    void fetchInitialData();
  }, [_hasHydrated, fetchInitialData, needsLegacyCatalog]);

  return (
    <div className="storefront-palette flex min-h-screen flex-col" style={theme.variables as CSSProperties} {...theme.attributes}>
      <StoreRehydrator onSettings={setLiveAppearance} />
      {children}
    </div>
  );
}
