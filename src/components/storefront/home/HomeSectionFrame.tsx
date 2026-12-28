import type { ReactNode } from 'react';
import type { HomeSectionPlacement } from '@/lib/storefront/home-layout';

export function HomeSectionFrame({ placement, children }: { placement: HomeSectionPlacement; children: ReactNode }) {
  if (!placement.visible || children == null || children === false) return null;
  return <div className="home-section-placement" data-section={placement.id}
    data-width={placement.width} data-spacing={placement.spacing} data-device={placement.device}
    data-surface={placement.surface} data-columns={placement.columns} data-mobile-columns={placement.mobileColumns}>
    {children}
  </div>;
}
