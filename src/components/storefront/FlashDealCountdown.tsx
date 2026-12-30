'use client';

import { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';

function pad(n: number) { return String(n).padStart(2, '0'); }

/** Flas endirim geri sayımı — Temu/Trendyol tərzi təciliyyət (urgency).
    `end` ISO string-dir; vaxt keçibsə və ya başlanğıbsa null qaytarır.
    Hər saniyə yenilənir; aktiv pəncərə yoxdursa heç nə render etmir. */
export function FlashDealCountdown({ end, start, compact = false }: {
  end?: string | null;
  start?: string | null;
  compact?: boolean;
}) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!end || now === null) return null;
  const endMs = new Date(end).getTime();
  const startMs = start ? new Date(start).getTime() : null;
  if (!Number.isFinite(endMs)) return null;
  if (startMs !== null && Number.isFinite(startMs) && now < startMs) return null;

  const diff = endMs - now;
  if (diff <= 0) return null; // vaxtı keçib — badge göstərilmir

  const hours = Math.floor(diff / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  const seconds = Math.floor((diff % 60_000) / 1000);
  const urgent = diff < 3_600_000; // son 1 saat — qırmızı vurğu

  return (
    <span
      className={`rpc-flash-countdown inline-flex items-center gap-1 rounded-md font-black tabular-nums ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[11px]'
      } ${urgent ? 'bg-[#7f1d2d] text-[#fff7f5]' : 'bg-[#f4e4c1] text-[#5c3a06]'}`}
      aria-label={`Flas endirim:${hours} saat ${minutes} dəqiqə qaldı`}
    >
      <Timer className={compact ? 'size-2.5' : 'size-3'} aria-hidden="true" />
      {hours > 0 ? `${pad(hours)}:` : ''}{pad(minutes)}:{pad(seconds)}
    </span>
  );
}
