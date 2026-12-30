'use client';
import { memo } from 'react';
import { Truck } from 'lucide-react';

export const DeliveryGoal = memo(function DeliveryGoal({ subtotal: _subtotal }: { subtotal: number }) {
  return <section className="flex min-w-0 items-center gap-3 rounded-store border border-store-line bg-store-surface p-3 sm:p-4" aria-label="Çatdırılma">
    <span className="grid size-11 shrink-0 place-items-center rounded-store bg-store-brand text-store-on-brand"><Truck size={21} aria-hidden="true" /></span>
    <div className="min-w-0"><strong className="text-sm text-store-ink">Gün ərzində pulsuz çatdırılma</strong><p className="mt-1 text-xs text-store-muted">Müəyyən saat seçimi ödənişlidir.</p></div>
  </section>;
});
