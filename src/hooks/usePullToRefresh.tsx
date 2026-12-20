'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

const THRESHOLD = 90; // px — bu qədər aşağı çəkəndə refresh tetiklenir

/**
 * Mobil üçün pull-to-refresh.
 * Scroll container-in ən yuxarısında aşağı çəkəndə progress göstərir,
 * buraxanda `onRefresh`-i çağırır.
 *
 * İstifadə:
 *   const pull = usePullToRefresh(() => refetch());
 *   return <>{pull.element} ...səhifə...</>
 */
export function usePullToRefresh(onRefresh: () => void | Promise<void>, enabled = true) {
  const [progress, setProgress] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);
  const pulling = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    // Admin layout-da scroll <main class="overflow-y-auto"> içindədir;
    // storefront-də window scroll olur. Hər ikisini dəstəkləyirik.
    const getScroller = (): HTMLElement | null => {
      const main = document.querySelector<HTMLElement>('main.overflow-y-auto, main[class*="overflow-y-auto"]');
      return main ?? document.documentElement;
    };

    const atTop = (el: HTMLElement) => el.scrollTop <= 0;

    const onTouchStart = (e: TouchEvent) => {
      if (refreshing) return;
      const el = getScroller();
      if (!el || !atTop(el)) { startY.current = null; return; }
      startY.current = e.touches[0].clientY;
      pulling.current = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (startY.current === null || refreshing) return;
      const el = getScroller();
      if (!el || !atTop(el)) { setProgress(0); startY.current = null; return; }
      const dy = e.touches[0].clientY - startY.current;
      if (dy <= 0) { setProgress(0); return; }
      // Sürüşdürmə həddindən kiçikdirsə dartma
      const next = Math.min(dy / THRESHOLD, 1);
      pulling.current = next > 0.05;
      setProgress(pulling.current ? next : 0);
    };

    const onTouchEnd = () => {
      if (startY.current === null) return;
      const shouldRefresh = pulling.current && progress >= 1;
      startY.current = null;
      pulling.current = false;
      if (shouldRefresh) {
        setRefreshing(true);
        setProgress(0);
        Promise.resolve(onRefreshRef.current())
          .catch(() => undefined)
          .finally(() => setRefreshing(false));
      } else {
        setProgress(0);
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [enabled, refreshing]);

  const visible = progress > 0.12 || refreshing;
  const element: ReactNode = (
    <div
      className="admin-pull-hint"
      data-visible={visible}
      style={{ opacity: refreshing ? 1 : Math.min(1, progress * 1.6) }}
      role="status"
      aria-live="polite"
    >
      <RefreshCw
        className="h-3.5 w-3.5"
        style={{
          transform: refreshing ? undefined : `rotate(${progress * 360}deg)`,
          animation: refreshing ? 'admin-spin 0.8s linear infinite' : undefined,
        }}
      />
      {refreshing ? 'Yenilənir…' : progress >= 1 ? 'Buraxın — yenilə' : 'Yeniləmək üçün aşağı çəkin'}
    </div>
  );

  return { element, refreshing, progress };
}

export default usePullToRefresh;
