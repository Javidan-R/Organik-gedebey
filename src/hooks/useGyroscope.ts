// src/hooks/useGyroscope.ts
'use client';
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
  const [data, setData] = useState<GyroscopeData>({ x: 0, y: 0, supported: false, permission: 'unsupported' });
  const frameRef = useRef<number | null>(null);
  const latestRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const DOE = window.DeviceOrientationEvent as DeviceOrientationEventWithPermission | undefined;
    if (!DOE) {
      setData(prev => ({ ...prev, supported: false, permission: 'unsupported' }));
      return;
    }

    let cancelled = false;
    const markSupported = () => setData(prev => ({ ...prev, supported: true }));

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
      markSupported();
    };

    // iOS 13+: əvvəl icazə tələb olunur
    if (typeof DOE.requestPermission === 'function') {
      setData(prev => ({ ...prev, supported: true, permission: 'prompt' }));
      DOE.requestPermission()
        .then(result => {
          if (cancelled) return;
          setData(prev => ({ ...prev, permission: result }));
          if (result === 'granted') attach();
        })
        .catch(() => setData(prev => ({ ...prev, permission: 'denied' })));
    } else {
      attach();
      setData(prev => ({ ...prev, permission: 'granted' }));
    }

    return () => {
      cancelled = true;
      window.removeEventListener('deviceorientation', handler);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [enabled]);

  return data;
}
