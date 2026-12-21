'use client';

import { useIntersectionObserver } from '@/hooks/useIntersectionObserver';
import type { CSSProperties, ReactNode } from 'react';

/**
 * LazySection — aşağıda qalan ağır bölmələri viewport-a yaxınlaşana qədər mount etmir.
 * SSR və ilk client render eyni placeholder-ı göstərir (hydration mismatch yox);
 * IntersectionObserverIntersect olanda real kontent mount olunur — beləliklə
 * həmin bölmələrin React tree-si, query-ləri və effektləri istifadəçi ora
 * çatana qədər ümumiyyətlə işə düşmür. Mobildə initial hydration yükünü kəskin
 * azaldır.
 *
 * QEYD: SEO üçün kritik məzmun (məhsul grid-ləri) bununla wrap edilməməlidir —
 * yalnız marketinq/UI bölmələri üçün istifadə edin.
 */
export function LazySection({ children, minHeight = 340, className, rootMargin = '700px 0px' }: {
  children: ReactNode;
  /** Placeholder hündürlüyü — layout shift-i önləyir (px). */
  minHeight?: number;
  className?: string;
  rootMargin?: string;
}) {
  const { ref, isVisible } = useIntersectionObserver({ rootMargin, threshold: 0 });

  return (
    <div
      ref={ref}
      className={className}
      style={isVisible ? undefined : ({ minHeight, contentVisibility: 'auto' } as CSSProperties)}
      aria-hidden={isVisible ? undefined : true}
    >
      {isVisible ? children : null}
    </div>
  );
}

type RevealItemProps = {
  children: ReactNode;
  className?: string;
  /** Stagger delay (ms) — siyahılarda kaskad effekti üçün. */
  delay?: number;
  as?: 'div' | 'li' | 'article';
};

/**
 * RevealItem — IntersectionObserver əsaslı scroll-reveal.
 * `animation-timeline: view()` dəstəkləməyən brauzerlərdə (iOS Safari!)
 * kartların "heç hərəkət etməməsi" problemini həll edir. Dəstəkləyən
 * brauzerlərdə CSS tərəfdə fallback deaktiv olunur — iki animasiya toqquşmur.
 */
export function RevealItem({ children, className, delay = 0, as: Tag = 'div' }: RevealItemProps) {
  const { ref, isVisible } = useIntersectionObserver({ rootMargin: '60px 0px', threshold: 0.05 });
  return (
    <Tag
      ref={ref as never}
      className={[className, 'ui-reveal', isVisible ? 'is-visible' : ''].filter(Boolean).join(' ')}
      style={delay ? ({ '--reveal-delay': `${delay}ms` } as CSSProperties) : undefined}
    >
      {children}
    </Tag>
  );
}
