import { z } from 'zod';

export const vitalNames = ['LCP', 'FID', 'CLS', 'TTFB', 'FCP', 'INP'] as const;
export const vitalRatings = ['good', 'needs-improvement', 'poor'] as const;

export const webVitalInput = z.object({
  name: z.enum(vitalNames),
  value: z.number().finite().min(0).max(9_999_999.999),
  rating: z.enum(vitalRatings),
  url: z.string().max(500).transform((value, context) => {
    try {
      const url = new URL(value, 'https://relative.invalid');
      if ((!value.startsWith('/') && !/^https?:\/\//i.test(value)) || !['http:', 'https:'].includes(url.protocol)) {
        throw new Error('Invalid URL');
      }
      return url.pathname;
    } catch {
      context.addIssue({ code: 'custom', message: 'Səhifə ünvanı düzgün deyil' });
      return z.NEVER;
    }
  }),
  deviceType: z.enum(['mobile', 'tablet', 'desktop']).optional(),
  connectionType: z.string().max(50).optional(),
});

export type VitalName = (typeof vitalNames)[number];
export type VitalSummary = {
  totalMetrics: number;
  poorMetricsCount: number;
  metrics: { name: VitalName; average: number; samples: number; poor: number }[];
  alerts: { id: string; name: string; value: number; path: string; timestamp: string }[];
};

export function formatVitalValue(name: string, value: number): string {
  return name === 'CLS' ? value.toFixed(3) : `${Math.round(value)} ms`;
}

/* Core Web Vitals “good / needs-improvement / poor” həddiyatları (web.dev standartı). */
const thresholds: Record<VitalName, [number, number]> = {
  LCP: [2500, 4000],
  FCP: [1800, 3000],
  FID: [100, 300],
  INP: [200, 500],
  CLS: [0.1, 0.25],
  TTFB: [800, 1800],
};

export function vitalRatingFor(name: VitalName, value: number) {
  const [good, poor] = thresholds[name];
  if (value <= good) return 'good' as const;
  if (value <= poor) return 'needs-improvement' as const;
  return 'poor' as const;
}

export const vitalMeta: Record<VitalName, { label: string; unit: string; hint: string }> = {
  LCP: { label: 'Ən böyük məzmun (LCP)', unit: 'ms', hint: 'Yaxşı ≤ 2.5s · Zəif > 4s' },
  FCP: { label: 'İlk məzmun (FCP)', unit: 'ms', hint: 'Yaxşı ≤ 1.8s · Zəif > 3s' },
  FID: { label: 'İlk gecikmə (FID)', unit: 'ms', hint: 'Yaxşı ≤ 100ms · Zəif > 300ms' },
  INP: { label: 'Əsas interaktivlik (INP)', unit: 'ms', hint: 'Yaxşı ≤ 200ms · Zəif > 500ms' },
  CLS: { label: 'Layout dəyişməsi (CLS)', unit: '', hint: 'Yaxşı ≤ 0.1 · Zəif > 0.25' },
  TTFB: { label: 'İlk bayt (TTFB)', unit: 'ms', hint: 'Yaxşı ≤ 800ms · Zəif > 1.8s' },
};

export const vitalRatingLabels: Record<(typeof vitalRatings)[number], string> = {
  good: 'Yaxşı',
  'needs-improvement': 'Orta',
  poor: 'Zəif',
};
