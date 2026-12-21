// src/hooks/useGyroscope.ts
'use client';
import { useHydrated } from '@/hooks/useHydrated';
import { useEffect, useRef, useState } from 'react';

export interface GyroscopeData {
  /** sola-sağ meyil (gamma), dərəcə */
  x: number;
  /** irəli-geriyə meyil (beta), dərəcə */
  y: number;
  /** cihaz dəstəkləyirmi */
  supported: boolean;
  /** icazə vəziyyəti (iOS 13+ requestPermission tələb edir) */
  permission: 'granted' | 'denied' | 'prompt' | 'unsupported';
}

type DeviceOrientationEventWithPermission = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

/**
 * Cihaz meyli (parallax/3D kart effekti üçün).
 * - iOS 13+ üçün requestPermission() dəstəyi
 * - rAF throttle — hər orientation event-də deyil, frame başına bir update
 * - unsupported cihazlarda supported=false qaytarır (caller fallback göstərir)
 */
export function useGyroscope(enabled = true): GyroscopeData {
  const hydrated = useHydrated();
  const [data, setData] = useState<{ x: number; y: number; permission?: 'granted' | 'denied' }>({ x: 0, y: 0 });
  const available = hydrated && enabled
    ? window.DeviceOrientationEvent as DeviceOrientationEventWithPermission | undefined
    : undefined;
  const frameRef = useRef<number | null>(null);
  const latestRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!available) return;
    let cancelled = false;

    const flush = () => {
      frameRef.current = null;
      const next = latestRef.current;
      if (!next || cancelled) return;
      setData(prev => (prev.x === next.x && prev.y === next.y ? prev : { ...prev, x: next.x, y: next.y }));
    };

    const handler = (e: DeviceOrientationEvent) => {
      if (e.gamma == null && e.beta == null) return;
      latestRef.current = {
        x: (e.gamma ?? 0) * 0.5,
        y: (e.beta ?? 0) * 0.3,
      };
      if (frameRef.current === null) {
        frameRef.current = requestAnimationFrame(flush);
      }
    };

    const attach = () => {
      window.addEventListener('deviceorientation', handler);
    };

    // iOS 13+: əvvəl icazə tələb olunur
    if (typeof available.requestPermission === 'function') {
      available.requestPermission()
        .then(result => {
          if (cancelled) return;
          setData(prev => ({ ...prev, permission: result }));
          if (result === 'granted') attach();
        })
        .catch(() => { if (!cancelled) setData(prev => ({ ...prev, permission: 'denied' })); });
    } else {
      attach();
    }

    return () => {
      cancelled = true;
      window.removeEventListener('deviceorientation', handler);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      latestRef.current = null;
    };
  }, [available]);

  return {
    x: available ? data.x : 0,
    y: available ? data.y : 0,
    supported: Boolean(available),
    permission: !available ? 'unsupported'
      : typeof available.requestPermission === 'function' ? data.permission ?? 'prompt' : 'granted',
  };
}
