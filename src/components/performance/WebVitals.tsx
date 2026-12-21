'use client';

import { useReportWebVitals } from 'next/web-vitals';

type Metric = Parameters<Parameters<typeof useReportWebVitals>[0]>[0];
type AnalyticsWindow = Window & { gtag?: (...args: unknown[]) => void };

let sampleVisit: boolean | undefined;

function reportVital(metric: Metric) {
  (window as AnalyticsWindow).gtag?.('event', metric.name, {
    value: Math.round(metric.name === 'CLS' ? metric.value * 1000 : metric.value),
    event_label: metric.id,
    non_interaction: true,
  });

  const { pathname } = window.location;
  if (process.env.NODE_ENV !== 'production' || /^\/(admin|account|checkout|auth|pos)(\/|$)/.test(pathname)) return;
  sampleVisit ??= Math.random() < 0.05;
  if (!sampleVisit) return;

  const body = JSON.stringify({ name: metric.name, value: metric.value, rating: metric.rating, url: pathname });
  void fetch('/api/analytics/web-vitals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {});
}

export function WebVitals() {
  useReportWebVitals(reportVital);
  return null;
}
