'use client';

import type { ReactNode } from 'react';
import type { CSSProperties } from 'react';
import { useIntersectionObserver } from '@/hooks/useIntersectionObserver';
import type { HomeSectionPlacement } from '@/lib/storefront/home-layout';

/**
 * HomeSectionFrame — hər ana səhifə section-ı üçün vahid wrapper.
 * Scroll-ə yaxınlaşanda `.ui-reveal` transition-i işə düşür (bir dəfə,
 * transform/opacity only); `index` verilsə section-lar yuxarıdan aşağı
 * 48ms-lik stagger ilə kaskad effekti verir (max 4 addım — 200ms).
 */
export function HomeSectionFrame({ placement, children, index = 0 }: {
  placement: HomeSectionPlacement;
  children: ReactNode;
  index?: number;
}) {
  const { ref, isVisible } = useIntersectionObserver({ rootMargin: '80px 0px', threshold: 0.04 });
  if (!placement.visible || children == null || children === false) return null;
  /* İlk section (adətən hero) reveal-siz — kritik məzmun hydration-dan
     əvvəl də görünür, scroll-reveal yalnız aşağı bölmələrə tətbiq olunur. */
  const reveal = index > 0;
  const stagger = Math.min(index, 4) * 48;
  return <div
    ref={ref}
    className={`home-section-placement${reveal ? ` ui-reveal${isVisible ? ' is-visible' : ''}` : ''}`}
    style={reveal && stagger ? ({ '--reveal-delay': `${stagger}ms` } as CSSProperties) : undefined}
    data-section={placement.id}
    data-width={placement.width} data-spacing={placement.spacing} data-device={placement.device}
    data-surface={placement.surface} data-columns={placement.columns} data-mobile-columns={placement.mobileColumns}>
    {children}
  </div>;
}
