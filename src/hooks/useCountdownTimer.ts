import { useState, useEffect } from 'react';

function formatTimer(seconds: number | null) {
  if (seconds === null) return '—';
  return [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':');
}

export function useCountdownTimer(endsAt?: number): [number | null, typeof formatTimer] {
  const deadline = Number.isFinite(endsAt) ? endsAt : undefined;
  const [current, setCurrent] = useState<{ deadline: number; seconds: number }>();
  useEffect(() => {
    if (deadline === undefined) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const remaining = Math.max(0, deadline - Date.now());
      const seconds = Math.ceil(remaining / 1000);
      setCurrent({ deadline, seconds });
      if (seconds > 0) timer = setTimeout(tick, remaining % 1000 || 1000);
    };
    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [deadline]);
  return [current && current.deadline === deadline ? current.seconds : null, formatTimer];
}
