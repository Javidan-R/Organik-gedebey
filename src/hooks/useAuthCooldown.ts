'use client';
import { useEffect, useState } from 'react';
import { RequestError } from '@/lib/api/client';
/** Honor Retry-After without repeatedly submitting locked authentication requests. */
export function useAuthCooldown() {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
  const remaining = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    if (!until) return;
    const tick = () => { const time = Date.now(); setNow(time); if (time >= until) setUntil(0); };
    tick(); const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [until]);
  const startCooldown = (error: unknown) => {
    if (error instanceof RequestError && error.status === 429) {
      const time = Date.now(); setNow(time); setUntil(time + Math.min(86400, Math.max(1, error.retryAfter ?? 60)) * 1000);
    }
  };
  return { remaining, startCooldown };
}
