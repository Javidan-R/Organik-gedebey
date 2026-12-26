'use client';

import { memo } from 'react';
import { Check, Truck } from 'lucide-react';
import { estimateDelivery } from '@/lib/commerce/delivery';
import { useApp } from '@/lib/store';

export const DeliveryGoal = memo(function DeliveryGoal({ subtotal }: { subtotal: number }) {
  const threshold = useApp(state => state.storefrontConfig.freeShippingThreshold);
  const policy = useApp(state => state.storefrontConfig.deliveryPolicy);
  const { remaining, percent, free } = estimateDelivery(subtotal, threshold, policy);
  const progress = free ? 100 : percent;
  const Icon = free ? Check : Truck;

  return (
    <section className="min-w-0 rounded-store border border-store-line bg-store-surface p-3 text-store-ink shadow-store sm:p-4" aria-label="Çatdırılma imkanı">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-store bg-store-brand text-store-on-brand sm:size-12">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="text-sm font-semibold leading-snug">
            {free ? 'Pulsuz çatdırılma imkanı qazandınız' : 'Pulsuz çatdırılmaya yaxınlaşın'}
          </p>
          {!free && (
            <p className="mt-0.5 break-words text-xs leading-relaxed text-store-muted">
              Daha <strong className="font-semibold text-store-ink">{remaining.toFixed(2)} ₼</strong> məhsul seçin
            </p>
          )}
        </div>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-store-brand">{Math.floor(progress)}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Pulsuz çatdırılmaya doğru"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(progress)}
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-store-tint"
      >
        <div
          className="h-full origin-left rounded-full bg-store-brand motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out"
          style={{ transform: `scaleX(${progress / 100})` }}
        />
      </div>
    </section>
  );
});
