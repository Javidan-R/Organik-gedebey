'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Save, RotateCcw, ShoppingBasket, Truck, ShieldCheck, Timer,
  RefreshCw, AlertTriangle, Users, Package, Percent, CheckCircle2,
} from 'lucide-react';
import { adminFetch } from '@/lib/fetch-admin';
import { useApp } from '@/lib/store';
import type { StorefrontConfig } from '@/lib/types';
import toast from 'react-hot-toast';

type BasketRules = NonNullable<StorefrontConfig['basketRules']>;

const DEFAULTS: Required<Omit<BasketRules, 'volumeDiscount'>> & { volumeDiscount: NonNullable<BasketRules['volumeDiscount']> } = {
  minOrderAmount: 0,
  maxBasketItems: 100,
  maxLineQuantity: 100,
  freeDeliveryThreshold: 50,
  standardDeliveryFee: 3,
  stockReservationMinutes: 60,
  onPriceChange: 'warn',
  onOutOfStock: 'warn',
  guestMerge: 'merge',
  basketTimeoutDays: 30,
  crossSellEnabled: true,
  couponEnabled: false,
  volumeDiscount: { enabled: false, threshold: 100, percent: 5 },
};

const selectCls = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition';
const inputCls = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition';

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>}
    </label>
  );
}

function Toggle({ checked, onChange, label, desc }: { checked: boolean; onChange: (v: boolean) => void; label: string; desc?: string }) {
  return (
    <button type="button" onClick={() => onChange(!checked)}
      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-4 text-left transition ${checked ? 'border-emerald-300 bg-emerald-50/60' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
      <span>
        <span className="block text-sm font-bold text-slate-800">{label}</span>
        {desc && <span className="mt-0.5 block text-[11px] text-slate-500">{desc}</span>}
      </span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-emerald-600' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

export default function BasketConfigPage() {
  const storefrontConfig = useApp(s => s.storefrontConfig);
  const updateStorefrontConfig = useApp(s => s.updateStorefrontConfig);
  const [rules, setRules] = useState<BasketRules>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    adminFetch<{ settings: Partial<StorefrontConfig> }>('/api/admin/settings', { signal: controller.signal })
      .then(({ settings }) => {
        if (!controller.signal.aborted) setRules((settings.basketRules as BasketRules) ?? {});
      })
      .catch(() => toast.error('Ayarlar yüklənmədi'))
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const merged = useMemo(() => ({ ...DEFAULTS, ...rules, volumeDiscount: { ...DEFAULTS.volumeDiscount, ...(rules.volumeDiscount ?? {}) } }), [rules]);
  const patch = (p: Partial<BasketRules>) => { setRules(prev => ({ ...prev, ...p })); setDirty(true); };
  const num = (v: string) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

  const handleSave = async () => {
    setSaving(true);
    try {
      await adminFetch('/api/admin/settings', { method: 'POST', body: { basketRules: rules } });
      updateStorefrontConfig({ basketRules: rules });
      setDirty(false);
      toast.success('Səbət qaydaları saxlanıldı', { icon: '🧺' });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Saxlama alınmadı');
    } finally {
      setSaving(false);
    }
  };

  const effective = merged;

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-black uppercase tracking-[0.2em] text-emerald-700">KOMMERSİYA / SƏBƏT QAYDALARI</span>
          <h1 className="mt-1 flex items-center gap-2.5 text-2xl font-black text-slate-900 md:text-3xl">
            <ShoppingBasket className="h-7 w-7 text-emerald-700" /> Səbət Konfiqurasiyası
          </h1>
          <p className="mt-1 text-sm text-slate-500">Bütün səbət biznes qaydaları burada — hard-code yoxdur, storefront-a dərhal təsir edir.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => { setRules({}); setDirty(true); }}
            className="flex items-center gap-2 rounded-ui-sm border border-ui-line bg-ui-surface px-4 py-2.5 text-xs font-black uppercase tracking-wider text-ui-muted transition hover:border-slate-300">
            <RotateCcw className="h-4 w-4" /> Sıfırla
          </button>
          <button type="button" onClick={handleSave} disabled={saving || !dirty}
            className="flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-emerald-700/25 transition hover:bg-emerald-800 disabled:opacity-50">
            <Save className="h-4 w-4" /> {saving ? 'Saxlanılır…' : dirty ? 'Dəyişiklikləri saxla' : 'Yadda saxlanılıb'}
          </button>
        </div>
      </div>

      {dirty && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" /> Saxlanılmamış dəyişikliklər var — storefront köhnə qaydalarla işləyir.
        </motion.div>
      )}

      {/* Sifariş limitləri */}
      <section className="rounded-ui-lg border border-ui-line bg-ui-surface p-6 shadow-ui">
        <h2 className="mb-5 flex items-center gap-2 text-sm font-black uppercase tracking-wider text-slate-800">
          <Package className="h-4 w-4 text-emerald-700" /> Sifariş Limitləri
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Minimum sifariş (₼)" hint="0 = minimum yoxdur">
            <input type="number" min={0} step={0.01} className={inputCls} value={effective.minOrderAmount}
              onChange={e => patch({ minOrderAmount: num(e.target.value) })} />
          </Field>
          <Field label="Maks səbət sətri" hint="Ümumi səbət item sayı">
            <input type="number" min={1} max={500} className={inputCls} value={effective.maxBasketItems}
              onChange={e => patch({ maxBasketItems: Math.max(1, Math.floor(num(e.target.value))) })} />
          </Field>
          <Field label="Sətir üzrə maks miqdar" hint="Bir məhsuldan max ədəd">
            <input type="number" min={1} max={500} className={inputCls} value={effective.maxLineQuantity}
              onChange={e => patch({ maxLineQuantity: Math.max(1, Math.floor(num(e.target.value))) })} />
          </Field>
          <Field label="Səbət timeout (gün)" hint="Neçə gün sonra köhnə səbət silinir">
            <input type="number" min={1} max={365} className={inputCls} value={effective.basketTimeoutDays}
              onChange={e => patch({ basketTimeoutDays: Math.max(1, Math.floor(num(e.target.value))) })} />
          </Field>
        </div>
      </section>

      {/* Çatdırılma */}
      <section className="rounded-ui-lg border border-ui-line bg-ui-surface p-6 shadow-ui">
        <h2 className="mb-5 flex items-center gap-2 text-sm font-black uppercase tracking-wider text-slate-800">
          <Truck className="h-4 w-4 text-emerald-700" /> Çatdırılma Qaydaları
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pulsuz çatdırılma həddi (₼)">
            <input type="number" min={0} step={0.01} className={inputCls} value={effective.freeDeliveryThreshold}
              onChange={e => patch({ freeDeliveryThreshold: num(e.target.value) })} />
          </Field>
          <Field label="Standart çatdırılma haqqı (₼)">
            <input type="number" min={0} step={0.01} className={inputCls} value={effective.standardDeliveryFee}
              onChange={e => patch({ standardDeliveryFee: num(e.target.value) })} />
          </Field>
        </div>
      </section>

      {/* Davranış qaydaları */}
      <section className="rounded-ui-lg border border-ui-line bg-ui-surface p-6 shadow-ui">
        <h2 className="mb-5 flex items-center gap-2 text-sm font-black uppercase tracking-wider text-slate-800">
          <RefreshCw className="h-4 w-4 text-emerald-700" /> Stok və Qiymət Davranışı
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Qiymət dəyişəndə" hint="Checkout öncəsi qiymət yoxlaması">
            <select className={selectCls} value={effective.onPriceChange}
              onChange={e => patch({ onPriceChange: e.target.value as BasketRules['onPriceChange'] })}>
              <option value="warn">Xəbərdar et, seçimi müştəriyə verirəm</option>
              <option value="autoUpdate">Avtomatik yenilə</option>
              <option value="block">Sifarişi blokla</option>
            </select>
          </Field>
          <Field label="Stok bitəndə" hint="Checkout zamanı sıfır stok">
            <select className={selectCls} value={effective.onOutOfStock}
              onChange={e => patch({ onOutOfStock: e.target.value as BasketRules['onOutOfStock'] })}>
              <option value="warn">Xəbərdar et, saxla</option>
              <option value="remove">Səbətdən sil</option>
              <option value="keep">Heç nə etmə</option>
            </select>
          </Field>
          <Field label="Guest → login" hint="Qonaq səbəti hesabla birləşmə">
            <select className={selectCls} value={effective.guestMerge}
              onChange={e => patch({ guestMerge: e.target.value as BasketRules['guestMerge'] })}>
              <option value="merge">Birləşdir (cəmlə)</option>
              <option value="replace">Hesabdakını saxla</option>
              <option value="keepGuest">Qonaq səbətini saxla</option>
            </select>
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Stok rezervasiya müddəti (dəqiqə)" hint="Checkout-dan sonra stok nə qədər saxlanılır; 0 = rezervasiya yoxdur">
            <input type="number" min={0} max={10080} className={`${inputCls} max-w-xs`} value={effective.stockReservationMinutes}
              onChange={e => patch({ stockReservationMinutes: Math.max(0, Math.floor(num(e.target.value))) })} />
          </Field>
        </div>
      </section>

      {/* Endirim & Cross-sell */}
      <section className="rounded-ui-lg border border-ui-line bg-ui-surface p-6 shadow-ui">
        <h2 className="mb-5 flex items-center gap-2 text-sm font-black uppercase tracking-wider text-slate-800">
          <Percent className="h-4 w-4 text-emerald-700" /> Endirim və Satış
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Toggle checked={effective.crossSellEnabled !== false} onChange={v => patch({ crossSellEnabled: v })}
            label="Cross-sell aktivdir" desc="“Bunları da al” bölməsi səbət/səbət səhifəsində göstərilir" />
          <Toggle checked={effective.couponEnabled === true} onChange={v => patch({ couponEnabled: v })}
            label="Kupon kodları" desc="Endirim kuponu sahəsi checkout-da görünür (backend dəstəyi tələb olunur)" />
        </div>
        <div className="mt-4 rounded-2xl border border-ui-line bg-slate-50/60 p-4">
          <Toggle checked={effective.volumeDiscount.enabled === true}
            onChange={v => patch({ volumeDiscount: { ...effective.volumeDiscount, enabled: v } })}
            label="Həcm endirimi" desc="Səbət məbləği həddən yuxarı olarsa avtomatik faiz endirimi" />
          {effective.volumeDiscount.enabled && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Hədd (₼)" hint="Bu məbləğdən yuxarı sifarişlərə">
                <input type="number" min={0} step={0.01} className={inputCls} value={effective.volumeDiscount.threshold}
                  onChange={e => patch({ volumeDiscount: { ...effective.volumeDiscount, threshold: num(e.target.value) } })} />
              </Field>
              <Field label="Endirim (%)" hint="Maksimum 90%">
                <input type="number" min={0} max={90} step={0.5} className={inputCls} value={effective.volumeDiscount.percent}
                  onChange={e => patch({ volumeDiscount: { ...effective.volumeDiscount, percent: Math.min(90, num(e.target.value)) } })} />
              </Field>
            </motion.div>
          )}
        </div>
      </section>

      {/* Canlı xülasə */}
      <section className="rounded-3xl border border-emerald-200/60 bg-gradient-to-br from-emerald-950 to-emerald-900 p-6 text-white shadow-xl">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-black uppercase tracking-wider text-emerald-200">
          <ShieldCheck className="h-4 w-4" /> Cari Qaydaların Xülasəsi
        </h2>
        <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {[
            ['Minimum sifariş', effective.minOrderAmount > 0 ? `${effective.minOrderAmount} ₼` : 'Yoxdur'],
            ['Pulsuz çatdırılma', `${effective.freeDeliveryThreshold} ₼-dən yuxarı`],
            ['Standart fee', `${effective.standardDeliveryFee} ₼`],
            ['Maks səbət', `${effective.maxBasketItems} sətir / ${effective.maxLineQuantity} ədəd`],
            ['Stok rezervasiyası', effective.stockReservationMinutes > 0 ? `${effective.stockReservationMinutes} dəq` : 'Söndürülüb'],
            ['Qiymət dəyişikliyi', { warn: 'Xəbərdarlıq', autoUpdate: 'Avto-yeniləmə', block: 'Blok' }[effective.onPriceChange ?? 'warn']],
            ['Stok bitmə', { remove: 'Səbətdən sil', warn: 'Xəbərdar et', keep: 'Saxla' }[effective.onOutOfStock ?? 'warn']],
            ['Guest merge', { merge: 'Birləşdir', replace: 'Hesab saxlanılır', keepGuest: 'Qonaq saxlanılır' }[effective.guestMerge ?? 'merge']],
            ['Timeout', `${effective.basketTimeoutDays} gün`],
            ['Cross-sell', effective.crossSellEnabled !== false ? 'Aktiv' : 'Söndürülüb'],
            ['Kupon', effective.couponEnabled ? 'Aktiv' : 'Söndürülüb'],
            ['Həcm endirimi', effective.volumeDiscount.enabled ? `${effective.volumeDiscount.percent}% ≥ ${effective.volumeDiscount.threshold}₼` : 'Söndürülüb'],
          ].map(([k, v]) => (
            <div key={String(k)} className="flex items-center justify-between gap-3 rounded-xl bg-white/8 px-4 py-3 backdrop-blur-sm">
              <span className="flex items-center gap-2 text-emerald-100/80"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />{k}</span>
              <b className="text-white">{v}</b>
            </div>
          ))}
        </div>
      </section>

      <p className="flex items-center gap-2 pb-8 text-center text-[11px] text-slate-400">
        <Timer className="h-3.5 w-3.5" /> Qaydalar növbəti səhifə yükləməsində storefront-a tətbiq olunur ·
        <Users className="h-3.5 w-3.5" /> Yalnız ADMIN/SUPERADMIN dəyişə bilər
      </p>
    </div>
  );
}
