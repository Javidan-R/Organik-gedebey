import { useCallback, useEffect, useRef, useState } from 'react';

export function useThrottle<T>(value: T, limit: number): T {
  const [throttled, setThrottled] = useState<T>(() => value);
  const publish = useThrottledCallback((nextValue: T) => setThrottled(() => nextValue), limit);
  useEffect(() => { publish(value); }, [publish, value]);
  return throttled;
}

/** Run the first call immediately and publish the latest pending call at the next interval. */
export function useThrottledCallback<Args extends unknown[]>(callback: (...args: Args) => unknown, limit: number) {
  const callbackRef = useRef(callback);
  const lastRun = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => { callbackRef.current = callback; }, [callback]);
  useEffect(() => () => {
    clearTimeout(timer.current);
    lastRun.current = null;
  }, [limit]);

  return useCallback((...args: Args) => {
    clearTimeout(timer.current);
    const now = Date.now();
    const wait = lastRun.current === null ? 0 : Math.max(0, limit - (now - lastRun.current));
    const invoke = () => {
      lastRun.current = Date.now();
      callbackRef.current(...args);
    };
    if (wait > 0) timer.current = setTimeout(invoke, wait);
    else invoke();
  }, [limit]);
}
