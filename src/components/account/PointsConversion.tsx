'use client';
import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { requestJson } from '@/lib/api/client';
import { formatBonus, pointsToBonus, POINTS_PER_CONVERSION, CONVERSION_BONUS_QEPIK } from '@/lib/commerce/bonus';
export function PointsConversion({ points }: { points: number }) {
  const client = useQueryClient();
  const maximum = Math.max(0, Math.min(1_000_000, Math.floor(points / POINTS_PER_CONVERSION) * POINTS_PER_CONVERSION));
  const [input, setInput] = useState(String(POINTS_PER_CONVERSION));
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const busy = useRef(false);
  const attempt = useRef<{ points: number; id: string } | null>(null);
  const count = Number(input);
  const amount = pointsToBonus(count);
  const valid = amount > 0 && count <= maximum;
  async function convert() {
    if (!valid || pending || busy.current) return;
    busy.current = true;
    if (attempt.current?.points !== count) attempt.current = { points: count, id: crypto.randomUUID() };
    setPending(true); setFeedback('');
    try {
      const result = await requestJson<{ amount: number }>('/api/account/loyalty/convert', { method: 'POST', body: { points: count, operationId: attempt.current.id } });
      attempt.current = null;
      setFeedback(`${formatBonus(result.amount)} bonus balansınıza əlavə edildi.`);
      await Promise.all([client.invalidateQueries({ queryKey: ['account-loyalty'] }), client.invalidateQueries({ queryKey: ['account-orders'] })]);
      setInput(String(POINTS_PER_CONVERSION));
    } catch (error) { setFeedback(error instanceof Error ? error.message : 'Əməliyyat alınmadı'); }
    finally { busy.current = false; setPending(false); }
  }
  return <section className="account-panel"><h2 className="text-lg font-bold">Xalları bonusa çevir</h2><p className="mt-1 text-sm text-slate-600">{POINTS_PER_CONVERSION} xal = {formatBonus(CONVERSION_BONUS_QEPIK)} bonus. Çevrilən xallar balansdan çıxılır və səviyyənizə təsir edə bilər.</p>
    <div className="mt-3 grid grid-cols-2 gap-2"><div className="rounded-xl bg-emerald-50 p-3"><small>Mövcud xallar</small><strong className="block text-xl">{points}</strong></div><div className="rounded-xl bg-amber-50 p-3"><small>Əldə edilə bilən bonus</small><strong className="block text-xl">{formatBonus(pointsToBonus(maximum))}</strong></div></div>
    <label className="mt-4 grid gap-1 text-sm font-semibold">Çevriləcək xal<input type="number" inputMode="numeric" min={100} step={100} max={maximum} disabled={pending || maximum === 0} value={input} onChange={e => setInput(e.target.value)} className="min-h-12 rounded-xl border p-3 text-base" /></label>
    {valid && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">Çevrilmədən sonra {points - count} xal qalacaq.</p>}
    <div className="mt-3 flex flex-wrap items-center gap-2"><button type="button" disabled={pending || maximum === 0} className="min-h-11 rounded-xl border px-3 text-sm" onClick={() => setInput(String(maximum))}>Hamısını seç</button><button type="button" disabled={!valid || pending} onClick={() => void convert()} className="min-h-12 flex-1 rounded-xl bg-emerald-800 px-3 font-bold text-white disabled:opacity-50">{pending ? 'Çevrilir…' : `${formatBonus(amount)} bonusa çevir`}</button></div>
    {feedback && <p role="status" className="mt-3 text-sm">{feedback}</p>}
  </section>;
}
