'use client';
import { browserUuid } from '@/lib/browser-uuid';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from '@/lib/motion';
import {
  Heart, CalendarDays, ArrowUpRight, ArrowRight, BookmarkCheck, X, ShieldCheck,
  Loader2, RefreshCw, Sprout, Package, Clock, CheckCircle2, Hourglass,
  BadgePercent, Minus, Plus, Sparkles, BellRing, ClipboardList, Send,
} from 'lucide-react';
import { useUpcomingProducts } from '@/hooks/useFreshToday';
import { RusticProductCard } from '@/components/ui/organisms/RusticProductCard';
import { useApp } from '@/lib/store';
import { useFreshPlans } from '@/hooks/useFreshPlans';
import { reservationQuote, FRESH_LABELS } from '@/lib/fresh/rules';
import { FRESH_REQUEST_LABELS, freshDate, type FreshCampaign, type FreshRequestView, type ReservationView } from '@/lib/fresh/types';
import { formatCurrency } from '@/utils/product';
import type { Product } from '@/types/products';

type Props = { initialTab?: 'upcoming' | 'mine' };

const EASE = [0.32, 0.72, 0, 1] as const;

// ─── Vaxt köməkçiləri ────────────────────────────────────────────────────────

/** Hər `intervalMs`-də yenilənən "indi" — countdown-lar üçün yüngül ticker. */
function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** "3 gün 4 saat" / "45 dəq" / "vaxt bitdi" formatı. */
function timeLeftLabel(targetIso: string | undefined, now: number): { text: string; urgent: boolean; done: boolean } {
  if (!targetIso) return { text: '', urgent: false, done: false };
  const diff = new Date(targetIso).getTime() - now;
  if (diff <= 0) return { text: 'Vaxt bitdi', urgent: true, done: true };
  const mins = Math.floor(diff / 60_000);
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const rest = mins % 60;
  const urgent = diff < 24 * 3600_000;
  if (days > 0) return { text: `${days} gün ${hours > 0 ? `${hours} saat` : ''}`.trim(), urgent, done: false };
  if (hours > 0) return { text: `${hours} saat ${rest > 0 ? `${rest} dəq` : ''}`.trim(), urgent, done: false };
  return { text: `${Math.max(1, rest)} dəqiqə`, urgent, done: false };
}

/** Tutum faizi — progress bar üçün. */
function capacityPct(available: number, capacity: number): number {
  if (!capacity || capacity <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((available / capacity) * 100)));
}

// ─── Status stepper ──────────────────────────────────────────────────────────

const STATUS_ORDER = ['AWAITING_PAYMENT', 'CONFIRMED', 'READY', 'FULFILLED'] as const;
const STEP_META: Record<string, { label: string; icon: typeof Clock }> = {
  AWAITING_PAYMENT: { label: 'Ödəniş', icon: Hourglass },
  CONFIRMED: { label: 'Ayrılıb', icon: CheckCircle2 },
  READY: { label: 'Hazırdır', icon: Package },
  FULFILLED: { label: 'Təhvil', icon: CheckCircle2 },
};

function ReservationStepper({ status }: { status: string }) {
  const idx = STATUS_ORDER.indexOf(status as typeof STATUS_ORDER[number]);
  const terminal = idx === -1;
  return (
    <ol className="flex items-center gap-1" aria-label="Ayırma statusu">
      {STATUS_ORDER.map((step, i) => {
        const done = !terminal && i < idx;
        const active = !terminal && i === idx;
        const Icon = STEP_META[step].icon;
        return (
          <li key={step} className="flex flex-1 items-center gap-1">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[9px] font-black transition-colors ${
                done ? 'border-emerald-600 bg-emerald-600 text-white'
                : active ? 'border-[#133c2c] bg-[#133c2c] text-white'
                : 'border-stone-300 bg-white text-stone-400'
              }`}
              title={STEP_META[step].label}
            >
              {done ? <CheckCircle2 size={12} /> : <Icon size={12} />}
            </span>
            {i < STATUS_ORDER.length - 1 && (
              <span className={`h-0.5 flex-1 rounded ${done || active ? 'bg-emerald-500' : 'bg-stone-200'}`} />
            )}
          </li>
        );
      })}
    </ol>
  );
}

// ─── Kiçik UI atomları ───────────────────────────────────────────────────────

function StatChip({ icon: Icon, label, value }: { icon: typeof Package; label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-bold text-[#e5eadb] backdrop-blur">
      <Icon size={13} className="text-[#d8dba3]" />
      <b className="text-white tabular-nums">{value}</b> {label}
    </span>
  );
}

function CapacityBar({ available, capacity }: { available: number; capacity: number }) {
  const pct = capacityPct(available, capacity);
  const low = pct <= 25;
  return (
    <div>
      <div className="flex items-center justify-between text-[10px] font-bold">
        <span className={low ? 'text-red-700' : 'text-stone-500'}>
          {available > 0 ? `${available} paket üçün yer qalıb` : 'Bu partiya dolub'}
        </span>
        <span className="text-stone-400 tabular-nums">{pct}% açıq</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-200">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: EASE }}
          className={`h-full rounded-full ${low ? 'bg-gradient-to-r from-red-500 to-orange-400' : 'bg-gradient-to-r from-emerald-600 to-[#7fae5c]'}`}
        />
      </div>
    </div>
  );
}

function ArrivalChip({ at, now }: { at: string; now: number }) {
  const left = timeLeftLabel(at, now);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${
      left.done ? 'bg-stone-200 text-stone-600' : left.urgent ? 'bg-red-100 text-red-700' : 'bg-[#edf3e8] text-[#133c2c]'
    }`}>
      <CalendarDays size={11} />
      {left.done ? 'Gəliş vaxtı' : `Gəlişə ${left.text}`}
    </span>
  );
}

function WishButton({ saved, disabled, onClick }: { saved: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.82 }}
      disabled={disabled}
      aria-pressed={saved}
      aria-label={saved ? 'İstək siyahısından çıxar' : 'İstək siyahısına əlavə et'}
      onClick={onClick}
      className={`relative flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur transition-colors disabled:opacity-40 ${
        saved
          ? 'border-[#133c2c] bg-[#133c2c] text-white shadow-lg shadow-emerald-900/30'
          : 'border-stone-200 bg-white/90 text-stone-500 hover:border-[#133c2c]/50 hover:text-[#133c2c]'
      }`}
    >
      <Heart size={17} className={saved ? 'fill-current' : ''} />
      {saved && (
        <motion.span
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-amber-950"
        >
          <Sparkles size={9} className="fill-current" />
        </motion.span>
      )}
    </motion.button>
  );
}

// ─── Gələcək məhsul təklif paneli (RusticProductCard altında) ──────────────

function FreshOfferPanel({
  product, offers, saved, wishDisabled, onWish, onReserve, onRequest, openRequest, now,
}: {
  product: Product;
  offers: FreshCampaign[];
  saved: boolean;
  wishDisabled: boolean;
  onWish: () => void;
  onReserve: (c: FreshCampaign) => void;
  onRequest: () => void;
  openRequest?: FreshRequestView;
  now: number;
}) {
  return (
    <div className="space-y-2.5 rounded-2xl border border-[#e7dfcd] bg-[#fffdf7] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-black uppercase tracking-[.18em] text-[#133c2c]/60">
          Gələcək partiya
        </p>
        <button
          type="button"
          onClick={onWish}
          disabled={wishDisabled}
          aria-pressed={saved}
          className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[10px] font-black transition disabled:opacity-40 ${
            saved ? 'bg-[#133c2c] text-white' : 'border border-[#d8cdb4] bg-white text-[#133c2c] hover:bg-[#f5f0e3]'
          }`}
        >
          <Heart size={11} className={saved ? 'fill-current' : ''} />
          {saved ? 'Siyahıda' : 'İstək siyahısı'}
        </button>
      </div>

      {!offers.length && (
        <div className="rounded-xl border border-dashed border-[#c9bd9d] bg-[#f7f3e8] px-3.5 py-3">
          <p className="text-[11px] leading-5 text-stone-500">
            Ayırma təklifi hələ açılmayıb. Pulsuz istək sifarişi ilə gələndə xəbərdar olun — ödəniş tələb olunmur.
          </p>
          <button
            type="button"
            onClick={onRequest}
            className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#133c2c]/30 bg-white px-3 text-[11px] font-black text-[#133c2c] transition hover:bg-[#edf3e8]"
          >
            <Send size={12} /> İstək sifarişi ver
          </button>
        </div>
      )}

      {offers.length > 0 && openRequest && (
        <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-[10px] font-black text-emerald-800">
          <ClipboardList size={11} /> İstək sifarişiniz qəbul edilib
        </p>
      )}
      {offers.map(offer => {
        const soldOut = offer.available < 1;
        return (
          <div key={offer.id} className="space-y-2.5 rounded-xl border border-[#e7dfcd] bg-[#f5f0e3] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-black text-[#133c2c]">
                {offer.variantName} · <span className="tabular-nums">{formatCurrency(Number(offer.unitPrice))}</span>
                <span className="font-semibold text-stone-500"> / paket</span>
              </p>
              <ArrivalChip at={offer.arrivalAt} now={now} />
            </div>
            <CapacityBar available={offer.available} capacity={offer.capacity} />
            <p className="text-[10px] font-bold text-stone-500">
              <BadgePercent size={11} className="mr-1 inline text-emerald-700" />
              Ayırma haqqı <b className="text-[#133c2c]">{Number(offer.feePercent)}%</b> · ayrıca ödənilir
            </p>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={soldOut}
              onClick={() => onReserve(offer)}
              className={`flex min-h-11 w-full items-center justify-between rounded-xl px-4 text-xs font-black transition-colors ${
                soldOut
                  ? 'cursor-not-allowed bg-stone-200 text-stone-400'
                  : 'bg-[#133c2c] text-white shadow-md hover:bg-[#0d281b]'
              }`}
            >
              {soldOut ? 'Bu partiya dolub' : 'Mənim üçün ayır'}
              <ArrowUpRight size={15} />
            </motion.button>
          </div>
        );
      })}
      {offers.length > 0 && (
        <button
          type="button"
          onClick={onRequest}
          className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#c9bd9d] text-[11px] font-bold text-stone-500 transition hover:border-[#133c2c]/40 hover:text-[#133c2c]"
        >
          <Send size={12} /> {openRequest ? 'Sorğunu yenilə' : 'Pulsuz istək sifarişi'}
        </button>
      )}
    </div>
  );
}

// ─── İstək / ayırma kartları ────────────────────────────────────────────────

function WishRow({ wish, busy, onRemove }: { wish: { productId: string; name: string; slug: string; archived: boolean }; busy: boolean; onRemove: () => void }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -16 }}
      className="group flex items-center gap-3 border-t border-stone-100 py-3 first:border-t-0"
    >
      <Link href={`/products/${wish.slug}`} className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-[#133c2c] group-hover:underline">{wish.name}</p>
        {wish.archived && <p className="text-[10px] font-semibold text-amber-700">satışda deyil — partiya açılarsa xəbər verəcəyik</p>}
      </Link>
      <button
        type="button"
        disabled={busy}
        onClick={onRemove}
        aria-label={`${wish.name} istək siyahısından çıxar`}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
      >
        <X size={15} />
      </button>
    </motion.div>
  );
}

function ReservationCard({ view, busy, onCancel, now }: {
  view: ReservationView;
  busy: boolean;
  onCancel: () => void;
  now: number;
}) {
  const { reservation: r } = view;
  const status = r.status;
  const isAwaiting = status === 'AWAITING_PAYMENT';
  const expiry = isAwaiting ? timeLeftLabel(r.expiresAt, now) : null;
  const cancellable = ['AWAITING_PAYMENT', 'CONFIRMED', 'READY'].includes(status);
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-3 rounded-2xl border border-[#e7dfcd] bg-[#fffdf7] p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="font-serif text-lg leading-tight text-[#133c2c]">{view.productName}</h4>
          <p className="text-[11px] font-bold text-stone-500">{view.variantName} · {r.quantity} paket</p>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wide ${
          status === 'FULFILLED' ? 'bg-emerald-100 text-emerald-800'
          : status === 'CANCELLED' || status === 'EXPIRED' ? 'bg-stone-200 text-stone-500'
          : status === 'REFUND_PENDING' || status === 'REFUNDED' ? 'bg-amber-100 text-amber-800'
          : 'bg-[#edf3e8] text-[#133c2c]'
        }`}>
          {FRESH_LABELS[status] ?? status}
        </span>
      </div>

      <ReservationStepper status={status} />

      <dl className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-xl bg-[#f5f0e3] px-3 py-2">
          <dt className="font-bold uppercase tracking-wide text-stone-400">Ayırma haqqı</dt>
          <dd className="mt-0.5 font-black text-[#133c2c] tabular-nums">{formatCurrency(Number(r.feeTotal))} <span className="font-semibold text-stone-500">({Number(r.feePercent)}%)</span></dd>
        </div>
        <div className="rounded-xl bg-[#f5f0e3] px-3 py-2">
          <dt className="font-bold uppercase tracking-wide text-stone-400">Məhsul məbləği</dt>
          <dd className="mt-0.5 font-black text-[#133c2c] tabular-nums">{formatCurrency(Number(r.unitPrice) * r.quantity)}</dd>
        </div>
      </dl>
      <p className="text-[10px] leading-4 text-stone-500">
        Məhsul ayrıca sifarişlə alınır; bu, yalnız miqdar ayırmasıdır.
        {view.arrivalAt && <> Gəliş: <b>{freshDate(view.arrivalAt)}</b></>}
      </p>

      {isAwaiting && expiry && (
        <div className={`rounded-xl border p-3 text-[11px] leading-5 ${expiry.done ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
          <p className="font-black">
            {expiry.done ? 'Ödəniş müddəti bitib — ayırma avtomatik ləğv olunacaq' : `Ödəniş üçün qalan vaxt: ${expiry.text}`}
          </p>
          {view.paymentInstructions && <p className="mt-1 whitespace-pre-wrap">{view.paymentInstructions}</p>}
          <p className="mt-1 break-all">Köçürmə açıqlamasında kod: <b className="font-mono">{r.id.slice(0, 8).toUpperCase()}</b></p>
        </div>
      )}
      {status === 'REFUND_PENDING' && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-5 text-amber-800">
          Ayırma ləğv edilib. <b>{formatCurrency(Number(r.feeTotal))}</b> tam geri qaytarılmalıdır — admin təsdiqindən sonra tamamlanır.
        </p>
      )}

      {cancellable && (
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="min-h-10 text-[11px] font-bold text-red-700 underline underline-offset-2 hover:text-red-800 disabled:opacity-40"
        >
          Ayırmanı ləğv et
        </button>
      )}
    </motion.article>
  );
}

// ─── Əsas komponent ──────────────────────────────────────────────────────────

export default function FreshReservations({ initialTab = 'upcoming' }: Props) {
  const { user, campaigns, me, mutation } = useFreshPlans();
  const upcoming = useUpcomingProducts(50);
  const addToCart = useApp(state => state.addToCart);
  const [tab, setTab] = useState(initialTab);
  const [selected, setSelected] = useState<FreshCampaign | null>(null);
  const [requestFor, setRequestFor] = useState<Product | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const now = useNow(30_000);

  const wishes = me.data?.wishes ?? [];
  const reservations = me.data?.reservations ?? [];
  const requests = me.data?.requests ?? [];
  const products = upcoming.data?.products ?? [];
  // Məhsul üzrə ən son AÇIQ sorğu (New/IN_PROGRESS)
  const openRequestByProduct = useMemo(() => {
    const map = new Map<string, FreshRequestView>();
    for (const r of me.data?.requests ?? []) {
      const st = r.request.status;
      if ((st === 'NEW' || st === 'IN_PROGRESS') && !map.has(r.request.productId)) map.set(r.request.productId, r);
    }
    return map;
  }, [me.data?.requests]);
  const openCampaigns = campaigns.data?.campaigns.filter(c => c.enabled && c.available > 0) ?? [];

  const stats = useMemo(() => ({
    products: products.length,
    campaigns: openCampaigns.length,
    wishes: wishes.length,
    reservations: reservations.length,
  }), [products.length, openCampaigns.length, wishes.length, reservations.length]);

  async function act(body: unknown, success: string) {
    setMessage(null);
    try {
      await mutation.mutateAsync(body);
      setMessage({ text: success, ok: true });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Əməliyyat alınmadı', ok: false });
    }
  }

  return (
    <section aria-label="Gələcək nemətlər və mənim istək siyahım" className="space-y-5">
      {/* ── Hero ── */}
      <div className="relative overflow-hidden rounded-[30px] bg-gradient-to-br from-[#0d281b] via-[#133c2c] to-[#1d4634] p-6 text-[#fff8e8] sm:p-8">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[.13]"
          style={{ backgroundImage: 'radial-gradient(circle at 15% 20%, #d8dba3 0 2px, transparent 2px), radial-gradient(circle at 80% 70%, #a7c9a3 0 2px, transparent 2px)', backgroundSize: '90px 90px, 130px 130px' }} />
        <Sprout size={130} aria-hidden className="pointer-events-none absolute -right-4 -top-6 rotate-12 text-[#a7c9a3]/15" />
        <div className="relative">
          <p className="mb-3 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.24em] text-[#d8dba3]">
            <BellRing size={12} /> Yaylaq · növbəti məhsul partiyası
          </p>
          <h2 className="max-w-md font-serif text-3xl leading-[1.12] sm:text-[2.6rem]">
            Gələn nemətdə<br /><i className="text-[#e8d48a]">sizin də payınız olsun.</i>
          </h2>
          <p className="mt-4 max-w-lg text-sm leading-6 text-[#e5eadb]">
            Bəyəndiyinizi pulsuz istək siyahısına yazın. Miqdarı əvvəlcədən ayırmaq üçün
            ayrıca faiz əsaslı xidmət haqqını təsdiqləyin — məhsul qiymətinə əlavə olunmur.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <StatChip icon={Package} label="məhsul yolda" value={String(stats.products)} />
            <StatChip icon={BadgePercent} label="açıq ayırma" value={String(stats.campaigns)} />
            {user && <StatChip icon={Heart} label="istəyiniz" value={String(stats.wishes)} />}
          </div>
          <div className="mt-5 flex flex-wrap gap-2 text-[11px]">
            <span className="rounded-full border border-white/20 bg-white/5 px-3 py-1.5">İstək siyahısı pulsuzdur</span>
            <span className="rounded-full border border-white/20 bg-white/5 px-3 py-1.5">Ayırma haqqı ayrıca göstərilir</span>
            <span className="rounded-full border border-white/20 bg-white/5 px-3 py-1.5">Ləğvdə tam geri ödəniş</span>
          </div>
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="flex gap-1.5 rounded-2xl border border-[#e7dfcd] bg-[#f2eddf] p-1.5" role="tablist" aria-label="Siyahı seçimi">
        {([
          { key: 'upcoming', label: 'Gələcək nemətlər', count: stats.products, icon: Sprout },
          { key: 'mine', label: 'İstək siyahım', count: user ? stats.wishes : undefined, icon: BookmarkCheck },
        ] as const).map(t => {
          const active = tab === t.key;
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className={`relative flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-black transition-colors ${
                active ? 'text-white' : 'text-stone-600 hover:text-[#133c2c]'
              }`}
            >
              {active && (
                <motion.span layoutId="fresh-tab-pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-[#133c2c] shadow-md" />
              )}
              <Icon size={15} className="relative" />
              <span className="relative">{t.label}</span>
              {t.count != null && t.count > 0 && (
                <span className={`relative rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums ${active ? 'bg-amber-400 text-amber-950' : 'bg-white text-[#133c2c] border border-[#e7dfcd]'}`}>
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Auth prompt ── */}
      {!user && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-4">
          <p className="text-sm leading-6 text-amber-950">
            Siyahını hesabınızda saxlamaq və məhsul ayırmaq üçün daxil olun.
          </p>
          <Link href="/login?redirect=/fresh-today/wishlist" className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#133c2c] px-4 text-xs font-black text-white hover:bg-[#0d281b] transition">
            Hesabım <ArrowRight size={14} />
          </Link>
        </div>
      )}

      {/* ── Message ── */}
      <AnimatePresence>
        {message && (
          <motion.p
            role="status"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
              message.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {message.text}
          </motion.p>
        )}
      </AnimatePresence>
      {user && me.error && (
        <p role="alert" className="text-sm text-red-800">
          Şəxsi siyahı yüklənmədi. <button type="button" onClick={() => void me.refetch()} className="font-bold underline">Yenidən yoxla</button>
        </p>
      )}

      {/* ── Upcoming tab ── */}
      {tab === 'upcoming' ? (
        <>
          {(upcoming.loading || campaigns.isPending) && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2" aria-hidden>
              {[0, 1].map(i => (
                <div key={i} className="animate-pulse overflow-hidden rounded-[26px] border border-[#e7dfcd] bg-white">
                  <div className="aspect-[16/10] bg-stone-200" />
                  <div className="space-y-2 p-5"><div className="h-5 w-2/3 rounded bg-stone-200" /><div className="h-3 w-1/2 rounded bg-stone-200" /><div className="h-16 rounded-xl bg-stone-200" /></div>
                </div>
              ))}
            </div>
          )}
          {(upcoming.error || campaigns.error) && (
            <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
              <p className="font-bold">Gələcək partiyalar yüklənmədi</p>
              <p className="mt-1 text-xs">{campaigns.error?.message ?? upcoming.error}</p>
              <button type="button" onClick={() => { void campaigns.refetch(); }} className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-black text-red-800 border border-red-200">
                <RefreshCw size={13} /> Yenidən yoxla
              </button>
            </div>
          )}
          {!upcoming.loading && !upcoming.error && !products.length && (
            <div className="rounded-[26px] border border-dashed border-[#c9bd9d] bg-[#fbf8f0] p-10 text-center">
              <Sprout size={36} className="mx-auto text-[#133c2c]/40" />
              <p className="mt-3 font-serif text-xl text-[#133c2c]">Hələ gələcək partiya yoxdur</p>
              <p className="mt-1 text-xs text-stone-500">Yeni məhsul partiyaları elan ediləndə burada görünəcək — istək siyahısına əlavə edib ilk siz xəbərdar olun.</p>
            </div>
          )}
          {products.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {products.map((product, index) => {
                const productWished = wishes.some(w => w.productId === product.id);
                return (
                  <div key={product.id} className="flex min-w-0 flex-col gap-3">
                    <RusticProductCard
                      product={product}
                      addToCart={addToCart}
                      priority={index < 2}
                      index={index}
                      imageOverlay={
                        <WishButton
                          saved={productWished}
                          disabled={!user || mutation.isPending || !me.isSuccess}
                          onClick={() => void act({ action: 'wish', productId: product.id, saved: !productWished }, 'İstək siyahısı yeniləndi')}
                        />
                      }
                    />
                    <FreshOfferPanel
                      product={product}
                      offers={campaigns.data?.campaigns.filter(c => c.productId === product.id) ?? []}
                      saved={productWished}
                      wishDisabled={!user || mutation.isPending || !me.isSuccess}
                      onWish={() => void act({ action: 'wish', productId: product.id, saved: !productWished }, 'İstək siyahısı yeniləndi')}
                      onReserve={setSelected}
                      onRequest={() => setRequestFor(product)}
                      openRequest={openRequestByProduct.get(product.id)}
                      now={now}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* ── Mine tab ── */
        <div className="space-y-5">
          {user && me.isPending && (
            <p role="status" className="flex items-center gap-2 p-4 text-sm text-stone-600"><Loader2 size={16} className="animate-spin" /> Siyahınız yüklənir…</p>
          )}

          <div className="overflow-hidden rounded-[26px] border border-[#e7dfcd] bg-[#fffdf7]">
            <div className="flex items-center justify-between border-b border-[#efe8d8] px-5 py-4">
              <h3 className="flex items-center gap-2 font-serif text-xl text-[#133c2c]">
                <BookmarkCheck size={19} className="text-emerald-700" /> İstəklərim
              </h3>
              {wishes.length > 0 && <span className="rounded-full bg-[#edf3e8] px-2.5 py-1 text-[10px] font-black text-[#133c2c]">{wishes.length}</span>}
            </div>
            <div className="px-5 py-2">
              {!wishes.length && !me.isPending && (
                <p className="py-5 text-sm text-stone-500">Gələcək məhsullardakı ürək işarəsi ilə siyahınızı yaradın — pulsuzdur.</p>
              )}
              <AnimatePresence initial={false}>
                {wishes.map(wish => (
                  <WishRow
                    key={wish.productId}
                    wish={wish}
                    busy={mutation.isPending}
                    onRemove={() => void act({ action: 'wish', productId: wish.productId, saved: false }, 'İstək silindi')}
                  />
                ))}
              </AnimatePresence>
            </div>
          </div>

          <div>
            <h3 className="mb-3 flex items-center gap-2 font-serif text-2xl text-[#133c2c]">
              <ClipboardList size={20} className="text-emerald-700" /> İstək sifarişlərim
            </h3>
            {!requests.length && !me.isPending && (
              <p className="text-sm text-stone-500">Hələ istək sifarişiniz yoxdur — gələcək məhsullardan birinə «İstək sifarişi» verin, ödəniş tələb olunmur.</p>
            )}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {requests.map(view => {
                const st = view.request.status;
                return (
                  <motion.article
                    key={view.request.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-2.5 rounded-2xl border border-[#e7dfcd] bg-[#fffdf7] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link href={`/products/${view.slug}`} className="font-serif text-lg leading-tight text-[#133c2c] hover:underline">{view.productName}</Link>
                        <p className="text-[11px] font-bold text-stone-500">
                          {view.variantName ?? 'Variant seçilməyib'} · {view.request.quantity} ədəd
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wide ${
                        st === 'CONVERTED' ? 'bg-emerald-100 text-emerald-800'
                        : st === 'DECLINED' ? 'bg-stone-200 text-stone-500'
                        : 'bg-amber-100 text-amber-800'
                      }`}>
                        {FRESH_REQUEST_LABELS[st] ?? st}
                      </span>
                    </div>
                    {view.request.note && <p className="rounded-xl bg-[#f5f0e3] px-3 py-2 text-[11px] leading-5 text-stone-600">“{view.request.note}”</p>}
                    {view.request.adminNote && (
                      <p className="rounded-xl border border-[#d8cdb4] bg-white px-3 py-2 text-[11px] leading-5 text-stone-600">
                        <b className="text-[#133c2c]">Yaylaq:</b> {view.request.adminNote}
                      </p>
                    )}
                    <p className="text-[10px] font-semibold text-stone-400">{freshDate(view.request.createdAt)}</p>
                  </motion.article>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="mb-3 flex items-center gap-2 font-serif text-2xl text-[#133c2c]">
              <ShieldCheck size={20} className="text-emerald-700" /> Ayırmalarım
            </h3>
            {!reservations.length && !me.isPending && (
              <p className="text-sm text-stone-500">Hələ ödənişli ayırmanız yoxdur — &ldquo;Gələcək nemətlər&rdquo; tabından ilk partiyanı ayırın.</p>
            )}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {reservations.map(view => (
                <ReservationCard
                  key={view.reservation.id}
                  view={view}
                  busy={mutation.isPending}
                  now={now}
                  onCancel={() => {
                    if (window.confirm('Ayırmanı ləğv edirsiniz? Ödənilmiş ayırma haqqı tam geri ödəniş növbəsinə düşəcək.')) {
                      void act({ action: 'cancel', id: view.reservation.id }, 'Ləğv sorğusu qeydə alındı');
                    }
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {requestFor && (
        <RequestDialog
          product={requestFor}
          existing={openRequestByProduct.get(requestFor.id)}
          busy={mutation.isPending}
          onClose={() => setRequestFor(null)}
          onSubmit={async body => {
            await mutation.mutateAsync(body);
            setRequestFor(null);
            setMessage({ text: 'İstək sifarişiniz qeydə alındı — məhsul partiyası açıldıqda sizinlə əlaqə saxlanılacaq.', ok: true });
          }}
        />
      )}

      {selected && (
        <ReserveDialog
          campaign={selected}
          busy={mutation.isPending}
          onClose={() => { setSelected(null); void campaigns.refetch(); }}
          onReserve={async body => {
            await mutation.mutateAsync(body);
            setSelected(null);
            setTab('mine');
            setMessage({ text: 'Məhsul müvəqqəti ayrıldı. Ödəniş təlimatına baxın — təsdiqədək ödəniş gözləyir.', ok: true });
          }}
        />
      )}
    </section>
  );
}

// ─── Reserve dialog ──────────────────────────────────────────────────────────

function ReserveDialog({ campaign, busy, onClose, onReserve }: {
  campaign: FreshCampaign;
  busy: boolean;
  onClose: () => void;
  onReserve: (body: unknown) => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [quantity, setQuantity] = useState(1);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');
  const [id] = useState(() => browserUuid());
  const inFlight = useRef(false);

  useEffect(() => { ref.current?.showModal(); }, []);

  const maxQty = Math.max(1, Math.min(campaign.available, campaign.maxPerCustomer, 100));
  let quote: ReturnType<typeof reservationQuote> | null = null;
  try { quote = reservationQuote(Number(campaign.unitPrice), Number(campaign.feePercent), quantity); } catch { /* etibarsız təklif */ }

  const productTotal = Number(campaign.unitPrice) * (quantity || 0);
  const feeCentsPreview = quote ? Number(quote.feeTotal) : 0;

  return (
    <dialog
      ref={ref}
      onCancel={event => { if (busy) event.preventDefault(); else onClose(); }}
      onClose={onClose}
      aria-labelledby="fresh-reserve-title"
      className="m-auto max-h-[92dvh] w-[calc(100%-20px)] max-w-md overflow-y-auto rounded-[28px] border border-[#e7dfcd] bg-[#fffdf7] p-0 text-stone-800 shadow-2xl backdrop:bg-[#0d281b]/70 backdrop:backdrop-blur-sm"
    >
      {/* Header */}
      <div className="relative overflow-hidden rounded-t-[28px] bg-gradient-to-br from-[#0d281b] to-[#1d4634] px-6 pb-5 pt-6 text-[#fff8e8]">
        <Sprout size={90} aria-hidden className="pointer-events-none absolute -right-2 -top-3 rotate-12 text-white/10" />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#d8dba3]">Öncədən ayırma</p>
            <h2 id="fresh-reserve-title" className="mt-1.5 font-serif text-2xl leading-tight">{campaign.productName}</h2>
            <p className="mt-1 text-xs text-white/60">{campaign.variantName}</p>
          </div>
          <button type="button" aria-label="Bağla" disabled={busy} onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/20 text-white/80 hover:bg-white/10 disabled:opacity-40">
            <X size={17} />
          </button>
        </div>
      </div>

      <form
        className="space-y-5 px-6 py-6"
        onSubmit={async event => {
          event.preventDefault();
          if (!quote || !accepted || inFlight.current) return;
          inFlight.current = true;
          setError('');
          try {
            await onReserve({
              action: 'reserve',
              reservation: {
                id, campaignId: campaign.id, quantity,
                quotedUnitPrice: quote.unitPrice, quotedFeeTotal: quote.feeTotal,
                campaignVersion: campaign.updatedAt, acceptedTerms: true,
              },
            });
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Ayırma alınmadı');
          } finally {
            inFlight.current = false;
          }
        }}
      >
        {/* Miqdar stepper */}
        <div>
          <label htmlFor="fresh-qty" className="text-sm font-bold text-[#133c2c]">Paket sayı</label>
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              aria-label="Azalt"
              onClick={() => { setQuantity(q => Math.max(1, q - 1)); setAccepted(false); }}
              className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[#d8cdb4] bg-white text-lg font-black text-[#133c2c] transition hover:bg-[#f5f0e3] active:scale-95"
            >
              <Minus size={16} />
            </button>
            <input
              id="fresh-qty"
              type="number"
              min={1}
              max={maxQty}
              step={1}
              required
              value={quantity}
              onChange={e => { setQuantity(Number(e.target.value)); setAccepted(false); }}
              className="h-12 w-full min-w-0 rounded-xl border-2 border-[#d8cdb4] bg-white px-3 text-center text-lg font-black tabular-nums text-[#133c2c] outline-none focus:border-[#133c2c]"
            />
            <button
              type="button"
              aria-label="Artır"
              onClick={() => { setQuantity(q => Math.min(maxQty, q + 1)); setAccepted(false); }}
              className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[#d8cdb4] bg-white text-lg font-black text-[#133c2c] transition hover:bg-[#f5f0e3] active:scale-95"
            >
              <Plus size={16} />
            </button>
          </div>
          <p className="mt-1.5 text-[10px] font-semibold text-stone-500">Maksimum {maxQty} paket (hər müştəri üçün)</p>
        </div>

        {/* Qiymət açılımı */}
        <dl className="space-y-2.5 rounded-2xl border border-[#e7dfcd] bg-[#f5f0e3] p-4 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-stone-600">Gözlənilən məhsul məbləği <span className="text-[10px] text-stone-400">(ayrıca alınır)</span></dt>
            <dd className="font-bold tabular-nums">{formatCurrency(productTotal)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-stone-600">Ayırma haqqı <span className="text-[10px] text-stone-400">{Number(campaign.feePercent)}%</span></dt>
            <dd className="font-bold tabular-nums">{quote ? formatCurrency(feeCentsPreview) : '—'}</dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-[#d8cdb4] pt-2.5 font-black text-[#133c2c]">
            <dt>İndi ödəniləcək <span className="text-[10px] font-semibold text-stone-500">(yalnız xidmət haqqı)</span></dt>
            <dd className="tabular-nums">{quote ? formatCurrency(feeCentsPreview) : '—'}</dd>
          </div>
        </dl>

        <p className="text-[11px] leading-5 text-stone-500">
          Bu məbləğ ayrıca xidmət haqqıdır — məhsul qiymətindən çıxılmır. Məhsul gələndə ayrıca sifarişlə alınır;
          son satış qiyməti dəyişə bilər. Gəliş təxminidir: <b>{freshDate(campaign.arrivalAt)}</b>. Qəbulun sonu: <b>{freshDate(campaign.cutoffAt)}</b>.
        </p>

        {/* Şərtlər */}
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#d8cdb4] bg-white p-3.5 text-[11px] leading-5 text-stone-600 transition has-[:checked]:border-[#133c2c] has-[:checked]:bg-[#edf3e8]">
          <input
            type="checkbox"
            required
            checked={accepted}
            onChange={e => setAccepted(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[#133c2c]"
          />
          <span>
            Faizi və ayrıca xidmət haqqını qəbul edirəm. Ödənişin təsdiqi üçün ən çox 24 saatım olduğunu,
            vaxtın qəbul bağlananda bitə biləcəyini bilirəm. Təhvilədək ləğvdə ayırma haqqı tam qaytarılır.
          </span>
        </label>

        {error && (
          <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <p>{error}</p>
            <button type="button" onClick={onClose} className="min-h-10 font-bold underline">Bağla və təklifi yenilə</button>
          </div>
        )}

        <button
          type="submit"
          disabled={busy || !accepted || !quote}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#133c2c] px-4 text-sm font-black text-white shadow-lg shadow-emerald-900/25 transition hover:bg-[#0d281b] disabled:opacity-40"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={17} />}
          {busy ? 'Ayrılır…' : 'Şərtlərlə razıyam, ayır'}
        </button>
      </form>
    </dialog>
  );
}

// ─── Pulsuz istək sifarişi dialoqu ──────────────────────────────────────────

function RequestDialog({ product, existing, busy, onClose, onSubmit }: {
  product: Product;
  existing?: FreshRequestView;
  busy: boolean;
  onClose: () => void;
  onSubmit: (body: unknown) => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const variants = product.variants ?? [];
  const [variantId, setVariantId] = useState(existing?.request.variantId ?? variants[0]?.id ?? '');
  const [quantity, setQuantity] = useState(existing?.request.quantity ?? 1);
  const [note, setNote] = useState(existing?.request.note ?? '');
  const [error, setError] = useState('');
  const inFlight = useRef(false);

  useEffect(() => { ref.current?.showModal(); }, []);

  const variant = variants.find(v => v.id === variantId);

  return (
    <dialog
      ref={ref}
      onCancel={event => { if (busy) event.preventDefault(); else onClose(); }}
      onClose={onClose}
      aria-labelledby="fresh-request-title"
      className="m-auto max-h-[92dvh] w-[calc(100%-20px)] max-w-md overflow-y-auto rounded-[28px] border border-[#e7dfcd] bg-[#fffdf7] p-0 text-stone-800 shadow-2xl backdrop:bg-[#0d281b]/70 backdrop:backdrop-blur-sm"
    >
      <div className="relative overflow-hidden rounded-t-[28px] bg-gradient-to-br from-[#0d281b] to-[#1d4634] px-6 pb-5 pt-6 text-[#fff8e8]">
        <Send size={90} aria-hidden className="pointer-events-none absolute -right-2 -top-3 rotate-12 text-white/10" />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#d8dba3]">Pulsuz istək sifarişi</p>
            <h2 id="fresh-request-title" className="mt-1.5 font-serif text-2xl leading-tight">{product.name}</h2>
            <p className="mt-1 text-xs text-white/60">Ödəniş tələb olunmur — sadəcə niyyətinizi bildirin</p>
          </div>
          <button type="button" aria-label="Bağla" disabled={busy} onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/20 text-white/80 hover:bg-white/10 disabled:opacity-40">
            <X size={17} />
          </button>
        </div>
      </div>

      <form
        className="space-y-5 px-6 py-6"
        onSubmit={async event => {
          event.preventDefault();
          if (inFlight.current) return;
          inFlight.current = true;
          setError('');
          try {
            await onSubmit({
              action: 'request',
              request: {
                productId: product.id,
                variantId: variantId || undefined,
                quantity,
                note: note.trim() || undefined,
              },
            });
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Sorğu göndərilmədi');
          } finally {
            inFlight.current = false;
          }
        }}
      >
        {variants.length > 1 && (
          <div>
            <label htmlFor="fresh-req-variant" className="text-sm font-bold text-[#133c2c]">Variant</label>
            <select
              id="fresh-req-variant"
              value={variantId}
              onChange={e => setVariantId(e.target.value)}
              className="mt-2 min-h-12 w-full rounded-xl border-2 border-[#d8cdb4] bg-white px-3 text-sm font-bold text-[#133c2c] outline-none focus:border-[#133c2c]"
            >
              {variants.map(v => (
                <option key={v.id} value={v.id}>{v.name} · {formatCurrency(Number(v.price))}</option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="fresh-req-qty" className="text-sm font-bold text-[#133c2c]">Miqdar</label>
          <div className="mt-2 flex items-center gap-3">
            <button type="button" aria-label="Azalt" onClick={() => setQuantity(q => Math.max(1, q - 1))}
              className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[#d8cdb4] bg-white text-lg font-black text-[#133c2c] transition hover:bg-[#f5f0e3] active:scale-95">
              <Minus size={16} />
            </button>
            <input id="fresh-req-qty" type="number" min={1} max={100} step={1} required value={quantity}
              onChange={e => setQuantity(Number(e.target.value))}
              className="h-12 w-full min-w-0 rounded-xl border-2 border-[#d8cdb4] bg-white px-3 text-center text-lg font-black tabular-nums text-[#133c2c] outline-none focus:border-[#133c2c]" />
            <button type="button" aria-label="Artır" onClick={() => setQuantity(q => Math.min(100, q + 1))}
              className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[#d8cdb4] bg-white text-lg font-black text-[#133c2c] transition hover:bg-[#f5f0e3] active:scale-95">
              <Plus size={16} />
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="fresh-req-note" className="text-sm font-bold text-[#133c2c]">Qeyd <span className="font-semibold text-stone-400">(istəyə bağlı)</span></label>
          <textarea
            id="fresh-req-note"
            value={note}
            onChange={e => setNote(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Məs: 2 ədəd 500q, hədiyyə üçün, çatdırılma vaxtı…"
            className="mt-2 w-full rounded-xl border-2 border-[#d8cdb4] bg-white px-3 py-2.5 text-sm text-[#133c2c] outline-none focus:border-[#133c2c]"
          />
        </div>

        <p className="rounded-xl bg-[#edf3e8] px-3.5 py-3 text-[11px] leading-5 text-[#133c2c]">
          Bu, ödənişsiz istək sifarişidir — yalnız tələbinizi qeyd edir. Məhsul partiyası açıldıqda
          sizinlə əlaqə saxlanılacaq. Qiymət və mövcudluq o vaxt təsdiqlənəcək.
          {variant && <> Seçiminiz: <b>{variant.name}</b> · təxmini <b>{formatCurrency(Number(variant.price) * (quantity || 1))}</b>.</>}
        </p>

        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#133c2c] px-4 text-sm font-black text-white shadow-lg shadow-emerald-900/25 transition hover:bg-[#0d281b] disabled:opacity-40"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          {busy ? 'Göndərilir…' : existing ? 'Sorğunu yenilə' : 'İstək sifarişi ver'}
        </button>
      </form>
    </dialog>
  );
}
