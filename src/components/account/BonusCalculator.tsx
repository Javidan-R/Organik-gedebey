'use client';
import { useState } from 'react';
import { BONUS_EARN_PERCENT, bonusEarnQepik, formatBonus } from '@/lib/commerce/bonus';
export function BonusCalculator({ balance }: { balance: number }) {
  const [amount, setAmount] = useState('10');
  const valid = /^\d{1,7}(?:[.,]\d{1,2})?$/.test(amount);
  const spend = valid ? Number(amount.replace(',', '.')) : 0;
  const useBonus = Math.min(Math.max(0, Math.round(balance * 100)), Math.round(spend * 100));
  return <section className="account-panel">
    <div className="account-panel-heading"><div><h2>Bonus kalkulyatoru</h2><p>Təxmini alış məbləğindən {BONUS_EARN_PERCENT}% bonus hesablayın.</p></div></div>
    <label className="mt-3 grid gap-2 text-sm font-semibold">Alış məbləği (₼)<input inputMode="decimal" className="min-h-12 w-full rounded-xl border p-3 text-base" value={amount} onChange={e => setAmount(e.target.value)} /></label>
    {!valid && <p role="alert" className="mt-2 text-sm text-red-800">Düzgün məbləğ daxil edin.</p>}
    <div className="mt-3 grid grid-cols-2 gap-3" aria-live="polite"><div className="rounded-xl bg-emerald-50 p-3"><small>Gözlənilən bonus</small><strong className="block text-xl text-emerald-950">{formatBonus(bonusEarnQepik(spend))}</strong></div><div className="rounded-xl bg-amber-50 p-3"><small>Balansdan istifadə imkanı</small><strong className="block text-xl">{formatBonus(useBonus)}</strong></div></div>
    <p className="mt-2 text-xs text-slate-600">Yekun bonus məbləği sifariş təsdiqləndikdə hesablanır və təhvil verildikdən sonra balansa yazılır.</p>
  </section>;
}
