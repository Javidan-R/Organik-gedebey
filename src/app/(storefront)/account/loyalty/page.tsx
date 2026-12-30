'use client';
import { PointsConversion } from '@/components/account/PointsConversion';
import { BonusCalculator } from '@/components/account/BonusCalculator';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight, Award, BadgePercent, Gift, History, Leaf, Sparkles, TrendingUp, Wallet,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-store';
import { requestJson } from '@/lib/api/client';
import { analyticsMoney } from '@/lib/analytics/contracts';
import { BONUS_KIND_LABELS, BONUS_EARN_PERCENT, formatBonus } from '@/lib/commerce/bonus';

type BonusTransaction = {
  id: string;
  kind: 'EARN' | 'REDEEM' | 'CLAWBACK' | 'RESTORE' | 'CONVERT';
  amountAzn: number;
  balanceAfterAzn: number;
  note: string | null;
  pointsSpent?: number | null;
  orderId: string | null;
  createdAt: string;
};
type Loyalty = {
  loyalty: {
    points: number; tier: string; totalOrders: number; deliveredOrders: number;
    totalSpent: number; nextTier: string | null; pointsToNext: number; nextThreshold: number | null;
  };
  bonus: { balance: number; pending: number; earned: number; spent: number; converted: number; pointsConverted: number; reversed: number; restored: number; transactions: BonusTransaction[] };
  history: { page: number; limit: number; total: number; totalPages: number };
  measuredAt: string;
};

const TIERS = [
  { name: 'BRONZE', label: 'Bürünc', threshold: 0, color: 'bg-amber-700' },
  { name: 'SILVER', label: 'Gümüş', threshold: 1000, color: 'bg-slate-400' },
  { name: 'GOLD', label: 'Qızıl', threshold: 2500, color: 'bg-amber-400' },
  { name: 'PLATINUM', label: 'Platin', threshold: 5000, color: 'bg-violet-500' },
];

const KIND_STYLES: Record<BonusTransaction['kind'], { icon: typeof Gift; cls: string; sign: string }> = {
  CONVERT: { icon: Gift, cls: 'bg-amber-100 text-amber-800', sign: '+' },
  EARN: { icon: TrendingUp, cls: 'bg-emerald-100 text-emerald-700', sign: '+' },
  REDEEM: { icon: Wallet, cls: 'bg-blue-100 text-blue-700', sign: '−' },
  CLAWBACK: { icon: Award, cls: 'bg-rose-100 text-rose-700', sign: '−' },
  RESTORE: { icon: Gift, cls: 'bg-teal-100 text-teal-700', sign: '+' },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('az-AZ', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Baku',
  });
}

export default function LoyaltyPage() {
  const { user } = useAuth();
  const [historyFilter, setHistoryFilter] = useState<BonusTransaction['kind'] | 'all'>('all');
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ['account-loyalty', user?.id, historyFilter, page],
    enabled: !!user?.id,
    queryFn: ({ signal }) => requestJson<Loyalty>('/api/account/loyalty?' + new URLSearchParams({ kind: historyFilter, page: String(page) }), { signal, cache: 'no-store' }),
    staleTime: 30_000,
    retry: false,
  });
  const data = query.isError ? undefined : query.data;
  const loyalty = data?.loyalty;
  const bonus = data?.bonus;
  const history = (bonus?.transactions ?? []).filter(tx => historyFilter === 'all' || tx.kind === historyFilter);
  const tier = loyalty ? TIERS.find(t => t.name === loyalty.tier) : undefined;
  const progressPct = loyalty?.nextThreshold
    ? Math.max(0, Math.min(100, Math.round((loyalty.points / loyalty.nextThreshold) * 100)))
    : 100;

  return (
    <>
      <header className="account-page-heading">
        <span className="account-eyebrow"><Sparkles size={14} />DOĞMA SEÇİMLƏRİNİZİN İZİ</span>
        <h1>Bonuslar və xallarınız.</h1>
        <p>Hər sifarişdən bonus qazanın, növbəti sifarişdə istifadə edin.</p>
      </header>

      {query.isError && (
        <div role="alert" className="account-alert error">
          Bonus məlumatları yüklənmədi.
          <button onClick={() => void query.refetch()}>Yenidən cəhd et</button>
        </div>
      )}

      {/* ── Bonus balansı — əsas kart ─────────────────────────── */}
      <section className="account-welcome-card">
        <div>
          <span className="account-light-pill"><Gift size={13} />BONUS BALANSI</span>
          <h2>{bonus ? formatBonus(Math.round(bonus.balance * 100)) : '—'}</h2>
          <p>
            {bonus && bonus.balance > 0
              ? 'Sifariş zamanı "Bonuslarımı istifadə et" seçimi ilə məbləğinizə əlavə olunur.'
              : 'Hər 10 ₼-lik təhvil olunmuş sifarişə 0,50 ₼ bonus qazanırsınız.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/cart" className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white">
              Səbətə keç <ArrowRight size={15} />
            </Link>
            <Link href="/products" className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-4 py-2 text-sm font-bold text-emerald-900">
              Alış-verişə davam et
            </Link>
          </div>
        </div>
        <span className="account-welcome-art" aria-hidden="true"><Gift size={44} /></span>
      </section>

      {data && loyalty && bonus && (
        <>
          {/* ── Necə işləyir ──────────────────────────────────── */}
          <section className="account-panel">
            <div className="account-panel-heading">
              <div>
                <h2><BadgePercent size={18} />Necə işləyir?</h2>
                <p>Bonus avtomatik hesablanır — əlavə qeydiyyat tələb olunmur.</p>
              </div>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {[
                { icon: TrendingUp, title: 'Qazan', text: `Hər təhvil olunmuş sifarişdən ${BONUS_EARN_PERCENT}% bonus — 10 ₼-ə 0,50 ₼.` },
                { icon: Wallet, title: 'İstifadə et', text: 'Səbətdə "Bonuslarımı istifadə et" seçib məbləğinizə əlavə edin.' },
                { icon: History, title: 'İzlə', text: 'Bütün bonus əməliyyatları aşağıda tarixçə ilə saxlanılır.' },
              ].map(item => (
                <div key={item.title} className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-3.5">
                  <item.icon size={18} className="text-emerald-700" />
                  <p className="mt-2 text-sm font-black text-slate-900">{item.title}</p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">{item.text}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="account-panel">
            <h2 className="text-lg font-bold text-emerald-950">Bonus balansının bölgüsü</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[['İstifadə edilə bilər', Math.max(0, bonus.balance)], ['Alışdan qazanılan', bonus.earned], ['Xaldan çevrilən', bonus.converted], ['Sifarişdə istifadə', bonus.spent], ['Geri alınan', bonus.reversed], ['Bərpa edilən', bonus.restored]].map(([label, value]) => <div key={label} className="min-w-0 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3"><small className="block break-words text-slate-600">{label}</small><strong className="block text-lg tabular-nums text-emerald-950">{analyticsMoney(Number(value ?? 0))}</strong></div>)}
            </div>
            <p className="mt-3 text-sm text-slate-600">Cəmi {bonus.pointsConverted ?? 0} xal bonusa çevrilib.</p>
            {bonus.balance < 0 && <p role="status" className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">Qaytarılmış sifarişlərdən {analyticsMoney(-bonus.balance)} bonus düzəlişi qalır. Yeni qazanılan bonuslar əvvəlcə bu məbləği ödəyəcək.</p>}
          </section>
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4"><h2 className="font-bold text-amber-950">Gözlənilən bonus</h2><strong className="mt-1 block text-2xl text-amber-950">{formatBonus(Math.round(bonus.pending * 100))}</strong><p className="mt-1 text-sm text-amber-900">Aktiv sifarişlər ödənildikdən və təhvil verildikdən sonra balansınıza əlavə olunur.</p><Link href="/account/orders" className="mt-2 inline-flex min-h-11 items-center text-sm font-bold text-amber-950 underline">Sifarişləri izlə</Link></section>
          <BonusCalculator balance={bonus.balance} />
          <PointsConversion points={loyalty.points} />
          {/* ── Xal səviyyəsi ─────────────────────────────────── */}
          <section className="account-panel">
            <div className="account-panel-heading">
              <div>
                <h2><Award size={18} />Xal səviyyəniz</h2>
                <p>Balansınız saxlanılan hesab qeydlərindən gəlir.</p>
              </div>
              <strong>{tier?.label}</strong>
            </div>
            <div
              className="account-completion-bar" role="progressbar"
              aria-label="Xal səviyyəsi" aria-valuemin={0}
              aria-valuemax={loyalty.nextThreshold ?? 5000} aria-valuenow={Math.min(loyalty.points, loyalty.nextThreshold ?? 5000)}
            >
              <span style={{ width: `${progressPct}%` }} />
            </div>
            <div className="account-loyalty-tiers">
              {TIERS.map(t => (
                <div key={t.name} data-current={t.name === loyalty.tier}>
                  <Award size={20} />
                  <strong>{t.label}</strong>
                  <small>{t.threshold} xaldan</small>
                  {t.name === loyalty.tier && <span>Cari səviyyə</span>}
                </div>
              ))}
            </div>
            {loyalty.nextTier && (
              <p className="mt-2 text-xs font-semibold text-slate-500">
                Növbəti səviyyəyə ({loyalty.nextTier === 'SILVER' ? 'Gümüş' : loyalty.nextTier === 'GOLD' ? 'Qızıl' : 'Platin'}) {loyalty.pointsToNext} xal qalıb.
              </p>
            )}
          </section>

          {/* ── Statistika ────────────────────────────────────── */}
          <div className="account-stats">
            <Link href="/account/orders"><Gift size={21} /><strong>{loyalty.totalOrders}</strong><span>Bütün sifarişlər</span></Link>
            <Link href="/account/orders"><Award size={21} /><strong>{loyalty.deliveredOrders}</strong><span>Təhvil alınmış</span></Link>
            <Link href="/account/orders"><Leaf size={21} /><strong>{analyticsMoney(loyalty.totalSpent)}</strong><span>Alış-veriş</span></Link>
            <div><Wallet size={21} /><strong>{formatBonus(Math.round(bonus.earned * 100))}</strong><span>Ümumi qazandığı bonus</span></div>
          </div>

          {/* ── Bonus tarixçəsi ───────────────────────────────── */}
          <section className="account-panel">
            <div className="account-panel-heading">
              <div>
                <h2><History size={18} />Bonus tarixçəsi</h2>
                <p>Son əməliyyatlar — qazanma, istifadə və qaytarma.</p>
              </div>
            </div>
            <label className="mt-3 grid gap-1 text-sm font-semibold">Əməliyyat növü<select className="min-h-11 rounded-xl border px-3" value={historyFilter} onChange={e => { setHistoryFilter(e.target.value as typeof historyFilter); setPage(1); }}><option value="all">Hamısı</option>{Object.entries(BONUS_KIND_LABELS).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}</select></label>
            {history.length === 0 ? (
              <p className="mt-3 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                Seçilən növ üzrə bonus əməliyyatı yoxdur.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {history.map(tx => {
                  const style = KIND_STYLES[tx.kind] ?? KIND_STYLES.EARN;
                  const Icon = style.icon;
                  return (
                    <li key={tx.id} className="flex items-center gap-3 py-2.5">
                      <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${style.cls}`}>
                        <Icon size={16} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-slate-800">
                          {BONUS_KIND_LABELS[tx.kind] ?? tx.kind}
                        </span>
                        <span className="block break-words text-xs text-slate-500">
                          {tx.note ?? formatDate(tx.createdAt)} · {formatDate(tx.createdAt)}
                          {!!tx.pointsSpent && <span className="block">−{tx.pointsSpent} xal</span>}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className={`block text-sm font-black ${tx.amountAzn >= 0 ? 'text-emerald-700' : 'text-slate-700'}`}>
                          {style.sign}{formatBonus(Math.round(Math.abs(tx.amountAzn) * 100))}
                        </span>
                        <span className="block text-[10px] text-slate-400">
                          qalıq {formatBonus(Math.round(tx.balanceAfterAzn * 100))}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {data.history && <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm"><button type="button" disabled={page <= 1 || query.isFetching} onClick={() => setPage(value => value - 1)} className="min-h-11 rounded-xl border px-3 disabled:opacity-40">Əvvəlki</button><span>{data.history.total} əməliyyat · {page}/{data.history.totalPages}</span><button type="button" disabled={page >= data.history.totalPages || query.isFetching} onClick={() => setPage(value => value + 1)} className="min-h-11 rounded-xl border px-3 disabled:opacity-40">Növbəti</button></div>}
          </section>

          <p className="account-insight-footnote">
            {new Date(data.measuredAt).toLocaleString('az-AZ', { timeZone: 'Asia/Baku' })} · Bakı vaxtı
          </p>
        </>
      )}

      <section className="account-panel">
        <h2>Balansınız haqqında</h2>
        <p className="mt-3 text-xs leading-7 text-slate-500">
          Bonus yalnız təhvil verilmiş (DELIVERED) sifarişlərdən hesablanır — ləğv və geri qaytarma
          hallarında müvafiq əməliyyat jurnalda əks olunur. Bonusun müddəti yoxdur və istənilən vaxt
          sifariş məbləğinə tətbiq oluna bilər.
        </p>
      </section>
    </>
  );
}
