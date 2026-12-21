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
