import { useEffect, useState, useRef } from 'react';
import { performanceMonitor, type PerformanceMetrics } from '@/utils/performanceMonitor';

/**
 * Hook to monitor performance metrics
 */
export function usePerformanceMonitor() {
  const [metrics, setMetrics] = useState<PerformanceMetrics[]>([]);


  useEffect(() => {
    const unsubscribe = performanceMonitor.subscribe((metric) => {
      setMetrics((prev) => [...prev, metric].slice(-100));
    });

    return () => { unsubscribe(); };
  }, []); 

  return {
    metrics,
    currentFPS: metrics.at(-1)?.fps ?? 0,
    averageFPS: performanceMonitor.getAverageFPS(),
    getWebVitals: () => {
      if (typeof window === 'undefined') return null;
      return {
        LCP: performance.getEntriesByType('largest-contentful-paint')[0]?.startTime || 0,
        FID: (() => { const entry = performance.getEntriesByType('first-input')[0]; return entry && 'processingStart' in entry && typeof entry.processingStart === 'number' ? entry.processingStart - entry.startTime : 0; })(),
        CLS: performance.getEntriesByType('layout-shift').reduce((acc, entry) => {
          if ('hadRecentInput' in entry && entry.hadRecentInput) return acc;
          return acc + ('value' in entry && typeof entry.value === 'number' ? entry.value : 0);
        }, 0),
      };
    },
  };
}

/**
 * Hook to measure component render time
 */
export function useRenderTime(componentName: string) {
  const renderCount = useRef(0);
  const totalRenderTime = useRef(0);

  useEffect(() => {
    renderCount.current++;
  });

  useEffect(() => {
    const started = performance.now();
    const endMeasure = performanceMonitor.measureRenderTime(componentName);
    return () => {
      endMeasure();
      totalRenderTime.current += performance.now() - started;
    };
  });

  return {
    get renderCount() { return renderCount.current; },
    get averageRenderTime() { return renderCount.current > 0 ? totalRenderTime.current / renderCount.current : 0; },
  };
}

/**
 * Hook to measure interaction time
 */
export function useInteractionTime() {
  const measure = (name: string) => {
    return performanceMonitor.measureInteraction(name);
  };

  return { measure };
}

/**
 * Hook to detect low performance mode
 */
export function useLowPerformanceMode(threshold: number = 30) {
  const { currentFPS } = usePerformanceMonitor();
  return currentFPS > 0 && currentFPS < threshold;
}
