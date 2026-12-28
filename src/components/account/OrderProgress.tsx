import { Check, ChevronDown, Circle, PackageCheck } from 'lucide-react';
import { orderDate, orderStatusLabel, orderWorkflow, type OrderStageDates } from '@/lib/commerce/order-view';

export function OrderProgress({ status, pickup, expired, dates, compact = false }: {
  status: string;
  pickup: boolean;
  expired?: boolean;
  dates?: OrderStageDates;
  compact?: boolean;
}) {
  const workflow = orderWorkflow(pickup, dates);
  const current = workflow.findIndex(step => step.status === status);
  const terminal = Boolean(expired) || current < 0;
  const steps = terminal ? workflow.filter(step => step.date) : workflow;
  const title = expired ? 'Təhvil müddəti bitib' : terminal ? orderStatusLabel(status, pickup) : workflow[current].label;

  const timeline = (
    <ol aria-label="Sifarişin gedişi" className="grid gap-2 pt-3 sm:grid-cols-2 xl:grid-cols-3">
      {steps.map((step, index) => {
        const active = !terminal && index === current;
        const reached = terminal || index < current || (status === 'DELIVERED' && index === current);
        return (
          <li key={step.status} aria-current={active ? 'step' : undefined}
            className={`flex min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2.5 ${active ? 'border-[#c7b070] bg-[#fff4d8] text-[#42351c]' : reached ? 'border-[#dce9d9] bg-[#eef5ec] text-[#234b33]' : 'border-[#e7e8e0] bg-white text-slate-600'}`}>
            <span className={`grid size-7 shrink-0 place-items-center rounded-full ${reached ? 'bg-[#dbead6]' : active ? 'bg-[#eddaa4]' : 'bg-slate-100'}`} aria-hidden="true">
              {reached ? <Check size={15} /> : active ? <PackageCheck size={15} /> : <Circle size={12} />}
            </span>
            <span className="min-w-0 text-xs">
              <strong className="block">{step.label}</strong>
              {step.date && <time dateTime={step.date} className="mt-0.5 block text-[11px]">{orderDate(step.date, true)}</time>}
            </span>
          </li>
        );
      })}
    </ol>
  );

  const progress = terminal ? null : Math.round((current + 1) / workflow.length * 100);
  const statusLine = (
    <span className="flex min-w-0 flex-1 flex-col gap-1 py-1 text-left">
      <span className="text-xs font-semibold uppercase tracking-wide text-[#5b6858]">Sifarişin gedişi</span>
      <strong className={`text-sm ${terminal ? 'text-rose-900' : 'text-yaylaq-pine'}`}>{title}</strong>
      {terminal && status === 'CANCELLED' && dates?.cancelledAt && <time dateTime={dates.cancelledAt} className="text-xs">{orderDate(dates.cancelledAt, true)}</time>}
      {!terminal && <span className="text-xs text-[#5b6858]">{status === 'DELIVERED' ? 'Tamamlanıb' : `Mərhələ ${current + 1} / ${workflow.length}`}</span>}
      {progress !== null && <span role="progressbar" aria-label="Sifarişin tamamlanması" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="block h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
        <span className="block h-full rounded-full bg-emerald-700 motion-safe:transition-[width]" style={{ width: `${progress}%` }}/>
      </span>}
    </span>
  );

  if (compact && steps.length) {
    return (
      <details className="order-tracking-panel group rounded-2xl border border-[#dce5d6] bg-[#f7faf4] px-3 py-2 sm:px-4">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
          {statusLine}
          <ChevronDown className="shrink-0 text-emerald-900 motion-safe:transition-transform group-open:rotate-180" size={19} aria-hidden="true" />
        </summary>
        {timeline}
      </details>
    );
  }

  return (
    <section aria-label="Sifarişin gedişi" className="rounded-2xl border border-[#dce5d6] bg-[#f7faf4] p-3 sm:p-4">
      {statusLine}
      {steps.length > 0 && timeline}
    </section>
  );
}
