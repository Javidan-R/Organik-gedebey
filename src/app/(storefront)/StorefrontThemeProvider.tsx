'use client';

import { StoreRehydrator } from '@/components/StoreRehydrator';
import { useEffect, useState, type CSSProperties } from 'react';
import { resolveStorefrontAppearance, type StorefrontAppearance } from '@/lib/storefront/appearance';

export function StorefrontThemeProvider({ children, appearance }: { children: React.ReactNode; appearance?: StorefrontAppearance }) {
  const [liveAppearance, setLiveAppearance] = useState<StorefrontAppearance>();
  const theme = resolveStorefrontAppearance(liveAppearance ?? appearance);

  // fontSizeScale → html font-size: bütün rem əsaslı ölçülər miqyaslanır
  useEffect(() => {
    const root = document.documentElement;
    if (theme.rootFontSizePx !== undefined) {
      root.style.fontSize = `${theme.rootFontSizePx}px`;
    } else {
      root.style.fontSize = '';
    }
    return () => { root.style.fontSize = ''; };
  }, [theme.rootFontSizePx]);

  return (
    <div className="storefront-palette flex min-h-screen flex-col" style={theme.variables as CSSProperties} {...theme.attributes}>
      <StoreRehydrator onSettings={setLiveAppearance} />
      {children}
    </div>
  );
}
