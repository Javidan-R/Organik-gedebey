'use client';

import { useIntersectionObserver } from '@/hooks/useIntersectionObserver';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';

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
export function LazySection({ children, minHeight = 340, className, id, rootMargin = '700px 0px' }: {
  children: ReactNode;
  /** Placeholder hündürlüyü — layout shift-i önləyir (px). */
  minHeight?: number;
  className?: string;
  id?: string;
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
  const attach = useCallback((node: HTMLDivElement | null) => {
    nodeRef.current = node;
    ref(node);
  }, [ref]);
  useEffect(() => {
    if (isVisible || fallbackVisible) return;
    const margin = Math.max(0, parseFloat(rootMargin) || 0);
    const check = () => {
      const el = nodeRef.current;
      if (!el || !el.getClientRects().length) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight + margin && rect.bottom > -margin) {
        setFallbackVisible(true);
      }
    };
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; check(); });
    };
    const checkHash = () => {
      if (id && window.location.hash === '#' + id) setFallbackVisible(true);
      schedule();
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('hashchange', checkHash);
    checkHash();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('hashchange', checkHash);
    };
  }, [isVisible, fallbackVisible, rootMargin, id]);

  const mounted = isVisible || fallbackVisible;

  return (
    <div
      ref={attach}
      id={id}
      className={className}
      style={mounted ? undefined : ({ minHeight } as CSSProperties)}
      aria-hidden={mounted ? undefined : true}
    >
      {mounted ? children : null}
    </div>
  );
}

type RevealItemProps = {
  children: ReactNode;
  className?: string;
  /** Stagger delay (ms) — siyahılarda kaskad effekti üçün. `index` veriləndə üstündür. */
  delay?: number;
  /** Siyahı indeksi — `delay` verilməyibsə `index * stagger` hesablanır (40–60ms aralığı). */
  index?: number;
  /** Index-based stagger addımı (ms) — default 48ms. */
  stagger?: number;
  as?: 'div' | 'li' | 'article';
};

/**
 * RevealItem — IntersectionObserver əsaslı scroll-reveal.
 * Spec: opacity 0→1 + translateY(12px→0), 300ms, bir dəfə trigger,
 * reduced-motion-da CSS tərəfdə animasiya söndürülür.
 * IO dəstəklənmirsə element birbaşa görünür (məzmum itmir).
 */
export function RevealItem({ children, className, delay, index, stagger = 48, as: Tag = 'div' }: RevealItemProps) {
  const { ref, isVisible } = useIntersectionObserver({ rootMargin: '60px 0px', threshold: 0.05 });
  /* IO dəstəklənmirsə element görünür qalır (məzmum itmir).
     useSyncExternalStore: server snapshot `true` qaytarır → SSR/ hydration
     eyni gizli vəziyyəti verir, IO-suz brauzerdə hydration-dan sonra
     birbaşa `is-visible` əlavə olunur (setState-in-effect lazım deyil). */
  const ioSupported = useSyncExternalStore(
    () => () => {},
    () => typeof IntersectionObserver !== 'undefined',
    () => true,
  );
  /* Index cap 8 — uzun siyahılarda son item-lar çox gecikmir (max ~384ms) */
  const effectiveDelay = delay ?? (index !== undefined ? Math.min(index, 8) * stagger : 0);
  const revealed = isVisible || !ioSupported;
  return (
    <Tag
      ref={ref as never}
      className={[className, 'ui-reveal', revealed ? 'is-visible' : ''].filter(Boolean).join(' ')}
      style={effectiveDelay ? ({ '--reveal-delay': `${effectiveDelay}ms` } as CSSProperties) : undefined}
    >
      {children}
    </Tag>
  );
}
