/* eslint-disable react-hooks/refs -- animasiya engine-i: dinamik dəyərlər + lazy-init ref pattern (framer-motion ilə eyni) */
// src/lib/motion/dom.ts
// DOM əsaslı hook-lar: useInView, useReducedMotion, useScroll, useMotionValueEvent.

'use client';

import { useEffect, useRef, useState, useContext, useSyncExternalStore } from 'react';
import { MotionValue } from './value';
import { MotionConfigContext } from './context';
import type { ScrollOptions, ViewportOptions } from './types';

// ─── useReducedMotion ────────────────────────────────────────────────────────
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
function subscribeReducedMotion(cb: () => void) {
  if (typeof window.matchMedia !== 'function') return () => {};
  const mq = window.matchMedia(reducedMotionQuery);
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', cb);
    return () => mq.removeEventListener('change', cb);
  }
  mq.addListener?.(cb);
  return () => mq.removeListener?.(cb);
}
function getReducedMotionSnapshot() {
  return typeof window.matchMedia === 'function' && window.matchMedia(reducedMotionQuery).matches;
}
function getReducedMotionServerSnapshot() {
  return false;
}

export function useReducedMotion(): boolean {
  const config = useContext(MotionConfigContext);
  const osReduced = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
  if (config?.reducedMotion === 'always') return true;
  if (config?.reducedMotion === 'never') return false;
  return osReduced;
}

// ─── useInView ───────────────────────────────────────────────────────────────
export function useInView<T extends Element = Element>(
  ref: React.RefObject<T | null>,
  options: ViewportOptions = {},
  enabled = true,
): boolean {
  const { once = false, amount = 0, margin } = options;
  const [inView, setInView] = useState(false);
  const firedRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    if (typeof IntersectionObserver === 'undefined') {
      const frame = requestAnimationFrame(() => setInView(true));
      return () => cancelAnimationFrame(frame);
    }
    if (firedRef.current && once) return;

    const threshold = typeof amount === 'number'
      ? Math.min(1, Math.max(0, amount))
      : amount === 'all' ? 1 : amount === 'some' ? 0 : 0;

    const observer = new IntersectionObserver(
      entries => {
        const entry = entries[0];
        if (!entry) return;
        const visible = entry.isIntersecting && entry.intersectionRatio >= threshold;
        if (visible) {
          firedRef.current = true;
          setInView(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setInView(false);
        }
      },
      { threshold: threshold === 0 ? 0 : threshold, rootMargin: margin },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, once, amount, margin, enabled]);

  return inView;
}

// ─── useScroll ───────────────────────────────────────────────────────────────
// Dəstəklənən: useScroll() və useScroll({target, offset:['start end','end start']})
export interface ScrollInfo {
  scrollX: MotionValue<number>;
  scrollY: MotionValue<number>;
  scrollXProgress: MotionValue<number>;
  scrollYProgress: MotionValue<number>;
}

export function useScroll(options?: ScrollOptions): ScrollInfo {
  const ref = useRef<ScrollInfo | null>(null);
  if (!ref.current) {
    ref.current = {
      scrollX: new MotionValue(0),
      scrollY: new MotionValue(0),
      scrollXProgress: new MotionValue(0),
      scrollYProgress: new MotionValue(0),
    };
  }
  const info = ref.current;

  useEffect(() => {
    const target = options?.target?.current ?? null;
    const offset = options?.offset;

    let raf = 0;
    const update = () => {
      raf = 0;
      if (target) {
        // Hədəf əsaslı progress (parallax üçün)
        const rect = target.getBoundingClientRect();
        const vh = window.innerHeight || document.documentElement.clientHeight;
        // offset ['start end','end start'] — hədəf viewport-dan keçmə progressi
        const p = Math.min(1, Math.max(0, (vh - rect.top) / (vh + rect.height || 1)));
        info.scrollYProgress.set(offset ? p : window.scrollY / Math.max(1, document.documentElement.scrollHeight - vh));
        info.scrollY.set(window.scrollY);
        info.scrollX.set(window.scrollX);
        const maxX = Math.max(1, document.documentElement.scrollWidth - window.innerWidth);
        info.scrollXProgress.set(window.scrollX / maxX);
      } else {
        const maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const maxX = Math.max(1, document.documentElement.scrollWidth - window.innerWidth);
        info.scrollY.set(window.scrollY);
        info.scrollX.set(window.scrollX);
        info.scrollYProgress.set(window.scrollY / maxY);
        info.scrollXProgress.set(window.scrollX / maxX);
      }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    const scrollEl = target ?? window;
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      scrollEl.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options?.target, JSON.stringify(options?.offset)]);

  return info;
}

// ─── useMotionValueEvent ─────────────────────────────────────────────────────
export function useMotionValueEvent<V>(
  mv: MotionValue<V>,
  event: 'change' | 'animationStart' | 'animationComplete',
  cb: (latest: V) => void,
) {
  const cbRef = useRef(cb);
  cbRef.current = cb;
  useEffect(() => {
    if (event === 'change') return mv.on('change', v => cbRef.current(v));
    return () => {};
  }, [mv, event]);
}
