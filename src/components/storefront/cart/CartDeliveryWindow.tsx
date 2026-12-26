'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from '@/lib/motion';
import { Truck, Store, Clock3, ChevronRight, CalendarCheck } from 'lucide-react';
import { usePickupSlots } from '@/hooks/usePickupSlots';
import { calendarDay } from '@/lib/commerce/pickup';

// ═══════════════════════════════════════════════════════════════════
// 🚚 CART DELIVERY WINDOW — çatdırılma pəncərəsi + götürmə slot preview
// "Çatdırılma" → 24–48 saat təxmini + cutoff məlumatı
// "Götürmə"   → növbəti günlər üçün real boş slot sayı (API-dən)
// ═══════════════════════════════════════════════════════════════════

const AZ_WEEKDAYS = ['Bazar', 'Bazar ertəsi', 'Çərşənbə axşamı', 'Çərşənbə', 'Cümə axşamı', 'Cümə', 'Şənbə'];

function dayOption(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return {
    key: calendarDay(d),
    short: offset === 0 ? 'Bu gün' : offset === 1 ? 'Sabah' : AZ_WEEKDAYS[d.getDay()],
  };
}

const DAYS = [dayOption(0), dayOption(1), dayOption(2)];

export const CartDeliveryWindow = () => {
  const [dayIndex, setDayIndex] = useState(1); // default: sabah
  const selected = DAYS[dayIndex] ?? DAYS[1];

  const { slots, hours, isLoading, error } = usePickupSlots({
    date: selected.key,
    checkout: true,
    enabled: true,
  });

  const available = useMemo(
    () => slots.filter((s) => s.isAvailable && !s.isHoliday && !s.isLunchBreak),
    [slots]
  );
  const firstSlot = available[0];
  const lastSlot = available[available.length - 1];

  return (
    <section className="rounded-3xl border-2 border-store-line bg-store-surface overflow-hidden">
      <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-store-line/70">
        {/* ── UNVANA ÇATDIRILMA ── */}
        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-black text-gray-900">Ünvana çatdırılma</p>
              <p className="text-[11px] font-semibold text-gray-500 mt-0.5">
                24–48 saat ərzində qapınızda
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2">
            <Clock3 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <p className="text-[11px] font-bold text-amber-800">
              Bu gün 18:00-a qədər sifariş → <span className="text-amber-900">növbəti gün təhvil</span>
            </p>
          </div>
        </div>

        {/* ── MAĞAZADAN GÖTÜRMƏ ── */}
        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-violet-50 border border-violet-100 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5 text-violet-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-black text-gray-900">Mağazadan götürmə</p>
              <p className="text-[11px] font-semibold text-gray-500 mt-0.5">
                Pulsuz · öz vaxtınızda
              </p>
            </div>
            <Link
              href="/pickup"
              className="shrink-0 inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 hover:text-emerald-800"
            >
              Ətraflı <ChevronRight className="w-3 h-3" />
            </Link>
          </div>

          {/* Gün seçimi */}
          <div className="mt-3 flex gap-1.5" role="tablist" aria-label="Götürmə günü">
            {DAYS.map((d, i) => (
              <button
                key={d.key}
                type="button"
                role="tab"
                aria-selected={dayIndex === i}
                onClick={() => setDayIndex(i)}
                className={`flex-1 rounded-xl px-2 py-1.5 text-[10px] font-black transition-all ${
                  dayIndex === i
                    ? 'bg-[#051F0A] text-[#B5E935]'
                    : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                }`}
              >
                {d.short}
              </button>
            ))}
          </div>

          {/* Slot statusu */}
          <div className="mt-2.5 min-h-[2rem] flex items-center">
            {isLoading ? (
              <p className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                <motion.span
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                  className="inline-block w-3 h-3 border-2 border-emerald-500 border-t-transparent rounded-full"
                />
                Vaxtlar yoxlanılır…
              </p>
            ) : error ? (
              <p className="text-[11px] font-semibold text-slate-400">Vaxtlar yüklənmədi</p>
            ) : available.length === 0 ? (
              <p className="text-[11px] font-bold text-rose-500">
                Bu gün üçün boş götürmə vaxtı yoxdur
              </p>
            ) : (
              <p className="text-[11px] font-bold text-emerald-800 flex items-center gap-1.5">
                <CalendarCheck className="w-3.5 h-3.5 text-emerald-600" />
                {available.length} boş vaxt
                {firstSlot && lastSlot && (
                  <span className="font-semibold text-slate-500">
                    · {firstSlot.startTime.slice(0, 5)}–{lastSlot.endTime.slice(0, 5)}
                  </span>
                )}
              </p>
            )}
          </div>
          {hours && !isLoading && (
            <p className="text-[10px] font-medium text-slate-400">
              İş saatları: {hours.startTime}–{hours.endTime} (Bakı vaxtı)
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
