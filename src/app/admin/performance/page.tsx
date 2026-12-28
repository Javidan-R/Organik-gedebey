'use client';

import { Activity, AlertCircle, CheckCircle2, Gauge, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';
import { formatVitalValue, vitalMeta, vitalRatingFor, vitalRatingLabels, type VitalName, type VitalSummary } from '@/lib/performance/vitals';

const number = new Intl.NumberFormat('az-AZ');
const time = new Intl.DateTimeFormat('az-AZ', {
  timeZone: 'Asia/Baku',
  dateStyle: 'short',
  timeStyle: 'short',
});

const ratingStyles: Record<string, { badge: string; bar: string; icon: typeof CheckCircle2 }> = {
  good: { badge: 'bg-emerald-100 text-emerald-700', bar: 'bg-emerald-500', icon: CheckCircle2 },
  'needs-improvement': { badge: 'bg-amber-100 text-amber-700', bar: 'bg-amber-500', icon: TrendingUp },
  poor: { badge: 'bg-red-100 text-red-700', bar: 'bg-red-500', icon: TrendingDown },
};

export default function PerformanceDashboard() {
  const summary = useQuery({
    queryKey: ['admin', 'web-vitals', '24h'],
    queryFn: ({ signal }) => adminFetch<VitalSummary>('/api/metrics/vitals', { signal, cache: 'no-store' }),
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: false,
  });
  const data = summary.data;

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-sm font-medium text-ui-muted">
            <Activity className="size-4" aria-hidden="true" /> Son 24 saat
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Saytın performansı</h1>
          <p className="text-sm text-ui-muted">Vitrin ziyarətlərindən seçilmiş real Web Vitals ölçümləri.</p>
        </div>
        <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-ui border border-ui-line bg-ui-surface px-4 text-sm font-semibold disabled:opacity-60"
          disabled={summary.isFetching} onClick={() => void summary.refetch()}>
          <RefreshCw className="size-4" aria-hidden="true" />
          {summary.isFetching ? 'Yenilənir…' : 'Yenilə'}
        </button>
      </header>

      {summary.isPending && (
        <p role="status" className="rounded-ui border border-ui-line bg-ui-surface p-5">Ölçümlər yüklənir…</p>
      )}
      {summary.isError && (
        <p role="alert" className="rounded-ui border border-ui-line bg-ui-surface p-5">
          {summary.error instanceof Error ? summary.error.message : 'Ölçümləri yükləmək mümkün olmadı.'}
        </p>
      )}
      {data && (
        <>
          <section aria-label="Ölçüm xülasəsi" className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-ui border border-ui-line bg-ui-surface p-5 shadow-ui">
              <Gauge className="mb-3 size-5" aria-hidden="true" />
              <p className="text-sm text-ui-muted">Ölçüm sayı</p>
              <p className="text-3xl font-semibold tabular-nums">{number.format(data.totalMetrics)}</p>
            </div>
            <div className="rounded-ui border border-ui-line bg-ui-surface p-5 shadow-ui">
              <AlertCircle className="mb-3 size-5" aria-hidden="true" />
              <p className="text-sm text-ui-muted">Zəif qiymətləndirilən ölçümlər</p>
              <p className="text-3xl font-semibold tabular-nums">{number.format(data.poorMetricsCount)}</p>
            </div>
          </section>

          {data.metrics.length > 0 ? (
            <section className="rounded-ui border border-ui-line bg-ui-surface p-5 shadow-ui">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">Göstəricilər üzrə orta dəyər</h2>
                <div className="flex items-center gap-3 text-xs text-ui-muted">
                  {(Object.keys(vitalRatingLabels) as Array<keyof typeof vitalRatingLabels>).map(rating => (
                    <span key={rating} className="inline-flex items-center gap-1.5">
                      <i className={`inline-block size-2 rounded-full ${ratingStyles[rating].bar}`} aria-hidden="true" />
                      {vitalRatingLabels[rating]}
                    </span>
                  ))}
                </div>
              </div>
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.metrics.map(metric => {
                  const meta = vitalMeta[metric.name as VitalName];
                  const rating = vitalRatingFor(metric.name as VitalName, metric.average);
                  const style = ratingStyles[rating];
                  const RatingIcon = style.icon;
                  return (
                    <div key={metric.name} className="rounded-ui border border-ui-line p-4">
                      <div className="flex items-start justify-between gap-2">
                        <dt className="text-sm font-semibold">{meta?.label ?? metric.name}</dt>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${style.badge}`}>
                          <RatingIcon className="size-3" aria-hidden="true" />
                          {vitalRatingLabels[rating]}
                        </span>
                      </div>
                      <dd className="mt-1 text-2xl font-semibold tabular-nums">{formatVitalValue(metric.name, metric.average)}</dd>
                      <dd className="mt-1 text-sm text-ui-muted">{number.format(metric.samples)} ölçüm · {number.format(metric.poor)} zəif</dd>
                      {meta && <dd className="mt-2 text-[11px] text-ui-muted">{meta.hint}</dd>}
                    </div>
                  );
                })}
              </dl>
            </section>
          ) : (
            <p className="rounded-ui border border-ui-line bg-ui-surface p-5 text-ui-muted">Son 24 saat üçün ölçüm qeydə alınmayıb.</p>
          )}

          {data.alerts.length > 0 && (
            <section className="rounded-ui border border-ui-line bg-ui-surface p-5 shadow-ui">
              <h2 className="mb-3 text-lg font-semibold">Son zəif nəticələr</h2>
              <ul className="divide-y divide-ui-line">
                {data.alerts.map(alert => (
                  <li key={alert.id} className="grid gap-1 py-3 sm:grid-cols-[1fr_auto] sm:gap-4">
                    <div className="min-w-0">
                      <p className="font-semibold">{vitalMeta[alert.name as VitalName]?.label ?? alert.name} · {formatVitalValue(alert.name, alert.value)}</p>
                      <p className="break-all text-sm text-ui-muted">{alert.path}</p>
                    </div>
                    <time className="text-sm text-ui-muted" dateTime={alert.timestamp}>{time.format(new Date(alert.timestamp))}</time>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
