'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Client navigation-da scroll-u səhifə başına qaytarır.
 * `scroll-behavior: smooth` html-də olduğu üçün Next-in ani scroll-u
 * animasiyaya çevrilib səhifə "ortasında" qala bilər — hər push
 * keçiddə açıq instant sıfırlama edirik. Brauzer back/forward
 * (popstate) zamanı isə Next-in scroll-restoration-ına icazə veririk.
 * Query-param dəyişiklikləri (filtrlər, tab-lar) scroll-u toxumur.
 */
export function ScrollToTop() {
  const pathname = usePathname();
  const isPopNavigation = useRef(false);
  const lastPathname = useRef(pathname);

  useEffect(() => {
    const onPopState = () => { isPopNavigation.current = true; };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    if (isPopNavigation.current) {
      isPopNavigation.current = false;
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);

  return null;
}
