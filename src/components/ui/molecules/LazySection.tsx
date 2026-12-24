'use client';

import { useIntersectionObserver } from '@/hooks/useIntersectionObserver';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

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

  /* Təhlükəsizlik: IntersectionObserver mobil kənar hallarda
     (dayandırılmış tab-dan qayıtma, sürətli/momentum scroll, Compose
     üçün level-5 container) entry göndərməyə bilər və bölmə boş
     placeholder kimi ilişib qalır. Scroll olanda elementin mövqeyini
     birbaşa yoxlayıb viewport+margin daxilindədirsə mount edirik —
     IO-nun qaçırdığı halı əllə tuturuq. */
  const [fallbackVisible, setFallbackVisible] = useState(false);
  const nodeRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (isVisible || fallbackVisible) return;
    const margin = Math.max(0, parseFloat(rootMargin) || 0);
    const check = () => {
      const el = nodeRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight + margin && rect.bottom > -margin) {
        setFallbackVisible(true);
      }
    };
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check, { passive: true });
    check();
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, [isVisible, fallbackVisible, rootMargin]);

  const mounted = isVisible || fallbackVisible;

  return (
    <div
      ref={node => { nodeRef.current = node; ref(node); }}
      className={className}
      style={mounted ? undefined : ({ minHeight, contentVisibility: 'auto' } as CSSProperties)}
      aria-hidden={mounted ? undefined : true}
    >
      {mounted ? children : null}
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
