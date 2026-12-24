// src/app/(storefront)/cart/page.tsx
'use client';
import { showCartAddition } from '@/lib/commerce/cart-feedback';
import { BasketCampaign } from '@/components/ui/organisms/BasketCampaign';
import { browserUuid } from '@/lib/browser-uuid';
import { OrderWhatsAppButton } from '@/components/account/OrderWhatsAppButton';
import { fulfillmentSummary, type OrderOverview } from '@/lib/commerce/order-view';
import { RealActivityBadge, useStorefrontActivity } from '@/components/activity/StorefrontActivity';

import { useApp, useHasHydrated, type Product } from '@/lib/store';
import { useAuth } from '@/lib/auth-store';
import { motion, AnimatePresence } from '@/lib/motion';
import toast from 'react-hot-toast';
import Link from 'next/link';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import {
  Trash2,
  Minus,
  Plus,
  ShoppingCart,
  Shield,
  ArrowLeft,
  CreditCard,
  MessageCircle,
  Gift,
  Truck,
  Heart,
  Award,
  ChevronRight,
  CheckCircle,
  Sparkles,
  Box,
  ChevronDown,
  ChevronUp,
  Flame,
  Package,
  Wand2,
  Lock,
  BadgeCheck,
  PartyPopper,
  CircleDollarSign,
  Landmark,
  Banknote,
  ShoppingBag,
} from 'lucide-react';
import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { FREE_DELIVERY_THRESHOLD, moneyCents } from '@/lib/commerce/rules';
import { checkoutPriceSchema, type CheckoutPrice } from '@/lib/commerce/delivery';
import type { PlaceOrderPayload } from '@/components/ui/molecules/HowItWorksModal';
import { Button } from '@/components/atoms/button';
import { useCartAvailability } from '@/hooks/useCartAvailability';
import { productOffer } from '@/lib/commerce/product-offer';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useBasketStore, type BasketCustomConfig } from '@/stores/basketStore';
import Image from '@/components/StorefrontImage';
import { resolveImageUrl } from '@/utils/product';
import { SocialFollow } from '@/components/storefront/SocialFollow';

const HowItWorksModal = dynamic(
  () =>
    import('@/components/ui/molecules/HowItWorksModal').then((mod) => ({
      default: mod.HowItWorksModal,
    })),
  { ssr: false }
);

// ═══════════════════════════════════════════════════════════════════
// 🎛️ QUANTITY CONTROL
// ═══════════════════════════════════════════════════════════════════
const QuantityControl = ({
  qty,
  onDecrease,
  onIncrease,
  onRemove,
  max,
}: {
  qty: number;
  onDecrease: () => void;
  onIncrease: () => void;
  onRemove: () => void;
  max?: number;
}) => (
  <div className="flex items-center bg-gradient-to-br from-store-tint to-store-surface rounded-xl overflow-hidden border-2 border-store-line shadow-sm">
    <button
      onClick={qty > 1 ? onDecrease : onRemove}
      className={`p-2.5 transition-all ${
        qty > 1
          ? 'hover:bg-emerald-100 text-emerald-600'
          : 'hover:bg-red-100 text-red-500'
      }`}
      aria-label={qty > 1 ? 'Azalt' : 'Sil'}
    >
      {qty > 1 ? <Minus className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
    </button>
    <div className="w-12 text-center text-sm font-black text-emerald-800 select-none">
      {qty}
    </div>
    <button
      onClick={onIncrease}
      disabled={max !== undefined && qty >= max}
      className="p-2.5 hover:bg-emerald-100 transition-all text-emerald-600 disabled:opacity-40"
      aria-label="Artır"
    >
      <Plus className="w-4 h-4" />
    </button>
  </div>
);

// ═══════════════════════════════════════════════════════════════════
// 🎯 FREE DELIVERY PROGRESS
// ═══════════════════════════════════════════════════════════════════
const FreeDeliveryProgress = ({ subtotal, threshold }: { subtotal: number; threshold?: number }) => {
  const effectiveThreshold = threshold && threshold > 0 ? threshold : FREE_DELIVERY_THRESHOLD;
  const target = moneyCents(effectiveThreshold) + 1;
  const cents = moneyCents(subtotal);
  const remaining = Math.max(0, target - cents);
  const currentPct = Math.min(100, cents / target * 100);
  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-2xl p-4 border-2 shadow-md overflow-hidden relative ${
        currentPct >= 100
          ? 'bg-gradient-to-r from-emerald-500 via-green-500 to-teal-500 border-emerald-300 text-white'
          : 'bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border-amber-300'
      }`}
    >
      <div className="flex items-start gap-3">
        <motion.div
          animate={
            currentPct >= 100
              ? { rotate: [0, -10, 10, 0], scale: [1, 1.2, 1] }
              : { y: [0, -3, 0] }
          }
          transition={{ duration: 2, repeat: Infinity }}
          className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 shadow-md ${
            currentPct >= 100 ? 'bg-white/20' : 'bg-store-surface'
          }`}
        >
          <Truck
            className={`w-6 h-6 ${
              currentPct >= 100 ? 'text-white' : 'text-amber-600'
            }`}
          />
        </motion.div>

        <div className="flex-1 min-w-0">
          {currentPct >= 100 ? (
            <>
              <p className="text-sm font-black mb-1 flex items-center gap-1.5">
                <PartyPopper className="w-4 h-4" />
                PULSUZ ÇATDIRILMA AKTİVDİR!
              </p>
              <p className="text-xs text-white/90 font-medium">
                Təbriklər! Sifarişiniz pulsuz çatdırılacaq 🎉
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-black text-amber-900 mb-1">
                Pulsuz çatdırılmaya{' '}
                <strong className="text-emerald-700">{(remaining / 100).toFixed(2)} ₼</strong> qaldı
              </p>
            </>
          )}

          <div
            className={`h-2.5 w-full rounded-full overflow-hidden mt-2 ${
              currentPct >= 100 ? 'bg-white/30' : 'bg-amber-200'
            }`}
          >
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${currentPct}%` }}
              transition={{ duration: 1, ease: 'easeOut' }}
              className={`h-full rounded-full ${
                currentPct >= 100
                  ? 'bg-store-surface'
                  : 'bg-gradient-to-r from-amber-500 to-orange-500'
              }`}
            />
          </div>
        </div>

        {currentPct < 100 && (
          <Link
            href="/products"
            className="shrink-0 inline-flex items-center gap-1 storefront-buy-button text-xs font-bold px-3 py-2"
          >
            <Plus className="w-3 h-3" />
            Əlavə et
          </Link>
        )}
      </div>
    </motion.div>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 MINIMUM SİFARİŞ XƏBƏRDARLIĞI (admin ayarından)
// ═══════════════════════════════════════════════════════════════════
const MinimumOrderNotice = ({ subtotal, amount, message }: { subtotal: number; amount: number; message?: string }) => {
  const remaining = Math.max(0, amount - subtotal);
  const pct = Math.min(100, (subtotal / amount) * 100);
  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-2xl p-4 border-2 shadow-md ${
        remaining <= 0
          ? 'bg-gradient-to-r from-emerald-500 to-teal-500 border-emerald-300 text-white'
          : 'bg-gradient-to-r from-rose-50 via-red-50 to-rose-50 border-rose-300'
      }`}
      role="status"
    >
      <div className="flex items-center gap-3">
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow ${remaining <= 0 ? 'bg-white/20' : 'bg-store-surface'}`}>
          <ShoppingBag className={`w-5 h-5 ${remaining <= 0 ? 'text-white' : 'text-rose-600'}`} />
        </div>
        <div className="flex-1 min-w-0">
          {remaining <= 0 ? (
            <p className="text-sm font-black">Minimum sifariş tələbi ödənildi ✓</p>
          ) : (
            <>
              <p className="text-sm font-black text-rose-900">
                {message || `Minimum sifariş məbləği ${amount.toFixed(2)} ₼`}
              </p>
              <p className="text-xs font-semibold text-rose-700 mt-0.5">
                Davam etmək üçün <strong>{remaining.toFixed(2)} ₼</strong> məhsul əlavə edin
              </p>
              <div className="h-2 w-full rounded-full bg-rose-200 mt-2 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                  className="h-full rounded-full bg-gradient-to-r from-rose-500 to-orange-500"
                />
              </div>
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 LIVE VIEWER TICKER
// ═══════════════════════════════════════════════════════════════════
const LiveViewerTicker = () => <RealActivityBadge scope="cart" />;

// ═══════════════════════════════════════════════════════════════════
// 🎯 TRUST BADGES ROW
// ═══════════════════════════════════════════════════════════════════
const TrustBadgesRow = () => {
  const badges = [
    { icon: Shield, label: 'Təhlükəsiz', desc: 'SSL Şifrələnmiş', color: 'emerald' },
    { icon: Truck, label: 'Sürətli', desc: '24-48 saat', color: 'amber' },
    { icon: Heart, label: '100% Təbii', desc: 'Sertifikatlı', color: 'rose' },
    { icon: Lock, label: 'Gizli', desc: 'Məlumatlarınız', color: 'slate' },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {badges.map((badge, i) => {
        const colorMap: Record<string, string> = {
          emerald: 'bg-emerald-50 text-emerald-700 border-store-line',
          amber: 'bg-amber-50 text-amber-700 border-amber-200',
          rose: 'bg-rose-50 text-rose-700 border-rose-200',
          slate: 'bg-slate-50 text-slate-700 border-slate-200',
        };
        return (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className={`${colorMap[badge.color]} border rounded-xl p-2 text-center`}
          >
            <badge.icon className="w-4 h-4 mx-auto mb-1" />
            <p className="text-[10px] font-black">{badge.label}</p>
            <p className="text-[8px] opacity-70 font-semibold">{badge.desc}</p>
          </motion.div>
        );
      })}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 URGENCY BANNER
// ═══════════════════════════════════════════════════════════════════
const UrgencyBanner = () => {
  /* Real iş məntiqi: hər gün 18:00 (Bakı) çevriminə qədər verilən sifarişlər
     növbəti gün təhvil planına düşür. Geri sayım həmin real cutoff-a gedir —
     gecə yarısına yox. Vaxt keçibsə countdown sabahkı cutoff-a keçir. */
  const [timeLeft, setTimeLeft] = useState({ hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    const updateTimer = () => {
      const now = new Date();
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Baku', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
      let cutoff = new Date(`${day}T18:00:00+04:00`).getTime();
      if (cutoff <= now.getTime()) cutoff += 86_400_000;
      const diff = Math.max(0, cutoff - now.getTime());
      setTimeLeft({
        hours: Math.floor(diff / 3600000),
        minutes: Math.floor((diff % 3600000) / 60000),
        seconds: Math.floor((diff % 60000) / 1000),
      });
    };
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-rose-500 via-red-500 to-orange-500 p-3 shadow-lg"
    >
      <motion.div
        animate={{ x: [-100, 100] }}
        transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent"
      />
      <div className="relative flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <motion.div
            animate={{ rotate: [0, 10, -10, 0] }}
            transition={{ duration: 1, repeat: Infinity }}
          >
            <Flame className="w-5 h-5 text-yellow-300 fill-yellow-300" />
          </motion.div>
          <div>
            <p className="text-xs font-black text-white">
              Sifariş etməyə tələsin!
            </p>
            <p className="text-[10px] text-white/90 font-semibold">
              Bu gün 18:00-a qədər sifariş verin, sabah əlinizdə
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 font-mono text-white font-black text-xs">
          <div className="bg-black/30 backdrop-blur-sm rounded px-1.5 py-1">
            {String(timeLeft.hours).padStart(2, '0')}
          </div>
          <span>:</span>
          <div className="bg-black/30 backdrop-blur-sm rounded px-1.5 py-1">
            {String(timeLeft.minutes).padStart(2, '0')}
          </div>
          <span>:</span>
          <div className="bg-black/30 backdrop-blur-sm rounded px-1.5 py-1">
            {String(timeLeft.seconds).padStart(2, '0')}
          </div>
        </div>
      </div>
      <p className="relative mt-1.5 text-[10px] font-semibold text-white/85">
        Yeni müştərilər: ilk sifarişlərə endirim + şərt daxilində pulsuz çatdırılma
      </p>
    </motion.div>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 SAVINGS BADGE
// ═══════════════════════════════════════════════════════════════════
const SavingsBadge = ({ saved }: { saved: number }) => {
  if (saved <= 0) return null;
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      className="inline-flex items-center gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white px-3 py-1.5 rounded-full shadow-md"
    >
      <CircleDollarSign className="w-3.5 h-3.5" />
      <span className="text-[10px] font-black">
        Məhsul endirimləri ilə {saved.toFixed(2)} ₼ qənaət
      </span>
    </motion.div>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 PAYMENT METHODS
// ═══════════════════════════════════════════════════════════════════
const PaymentMethods = () => (
  <div className="flex items-center justify-center gap-2 flex-wrap">
    {[
      { icon: Banknote, label: 'Nağd' },
      { icon: CreditCard, label: 'Kart' },
      { icon: Landmark, label: 'Köçürmə' },
    ].map((method, i) => (
      <div
        key={i}
        className="flex items-center gap-1 bg-slate-100 border border-ui-line rounded-lg px-2 py-1"
      >
        <method.icon className="w-3 h-3 text-slate-600" />
        <span className="text-[9px] font-black text-slate-700">
          {method.label}
        </span>
      </div>
    ))}
  </div>
);

// ═══════════════════════════════════════════════════════════════════
// 🎯 QUICK ADD PRODUCTS
// ═══════════════════════════════════════════════════════════════════
const QuickAddProducts = ({
  products,
  onAdd,
}: {
  products: Product[];
  onAdd: (id: string) => void;
}) => {
  const quickProducts = useMemo(() => products.flatMap(product => {
    const offer = productOffer(product);
    return offer.available ? [{ product, price: offer.price }] : [];
  }).slice(0, 3), [products]);

  if (quickProducts.length === 0) return null;

  return (
    <div className="bg-gradient-to-br from-purple-50 via-pink-50 to-rose-50 rounded-2xl border-2 border-purple-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-purple-600 animate-pulse" />
          <h3 className="text-xs font-black text-purple-900 uppercase tracking-wider">
            Sizin üçün seçdik
          </h3>
        </div>
        <span className="text-[9px] font-black text-purple-700 bg-white/60 px-2 py-0.5 rounded-full">
          AI
        </span>
      </div>
      <div className="space-y-2">
        {quickProducts.map(({ product: p, price }) => {
          return (
            <motion.div
              key={p.id}
              whileHover={{ x: 3 }}
              className="flex items-center gap-2 bg-white/80 backdrop-blur-sm rounded-xl p-2 border border-purple-100 hover:border-purple-300 transition-colors"
            >
              <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                <Image
                  src={resolveImageUrl(
                    p.images?.[0] || p.image,
                    '/placeholder.jpg'
                  )}
                  alt={p.name}
                  width={40}
                  height={40}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-black text-slate-900 truncate">
                  {p.name}
                </p>
                <p className="text-[10px] font-bold text-purple-700">
                  {price.toFixed(2)} ₼
                </p>
              </div>
              <motion.button
                whileTap={{ scale: 0.9 }}
                type="button"
                aria-label={`${p.name} səbətə əlavə et`}
                onClick={() => onAdd(p.id)}
                className="size-11 rounded-lg bg-purple-600 hover:bg-purple-700 text-white flex items-center justify-center shrink-0 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </motion.button>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 ABANDONED CART NOTICE
// ═══════════════════════════════════════════════════════════════════
const AbandonedCartNotice = ({ itemCount }: { itemCount: number }) => {
  if (itemCount === 0) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
      className="flex items-center gap-2 bg-blue-50 border-2 border-blue-200 rounded-xl p-3"
    >
      <motion.div
        animate={{ scale: [1, 1.15, 1] }}
        transition={{ duration: 2, repeat: Infinity }}
      >
        <Heart className="w-5 h-5 text-blue-600 fill-blue-600" />
      </motion.div>
      <div className="flex-1">
        <p className="text-[11px] font-black text-blue-900">
          Səbətinizdə {itemCount} gözəl məhsul gözləyir!
        </p>
        <p className="text-[10px] text-blue-700 font-semibold">
          Sifarişi tamamlayın, dadlı süfrəniz başlasın ✨
        </p>
      </div>
    </motion.div>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 GUARANTEE SEAL
// ═══════════════════════════════════════════════════════════════════
const GuaranteeSeal = () => (
  <motion.div
    initial={{ rotate: -5, opacity: 0 }}
    animate={{ rotate: 0, opacity: 1 }}
    className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-green-900 p-4 text-white shadow-xl"
  >
    <motion.div
      animate={{ rotate: 360 }}
      transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
      className="absolute -top-12 -right-12 w-32 h-32 border-2 border-dashed border-amber-400/30 rounded-full"
    />
    <div className="relative flex items-center gap-3">
      <motion.div
        animate={{ scale: [1, 1.1, 1] }}
        transition={{ duration: 2, repeat: Infinity }}
        className="w-12 h-12 rounded-full bg-amber-400 flex items-center justify-center shadow-lg shrink-0"
      >
        <BadgeCheck className="w-7 h-7 text-slate-900" />
      </motion.div>
      <div>
        <p className="text-xs font-black text-amber-300 uppercase tracking-wider">
          100% ZƏMANƏT
        </p>
        <p className="text-[11px] font-bold text-white/90 leading-tight mt-0.5">
          Keyfiyyətdən razı qalmazsanız — pulunuzu qaytarırıq!
        </p>
      </div>
    </div>
  </motion.div>
);

// ═══════════════════════════════════════════════════════════════════
// 🎯 SOCIAL PROOF
// ═══════════════════════════════════════════════════════════════════
const SocialProof = () => {
  const { data, isError } = useStorefrontActivity('cart');
  return (
    <section className="rounded-2xl border border-store-line bg-store-surface px-4 py-3">
      <h3 className="flex items-center gap-2 text-sm font-bold text-store-ink"><ShoppingCart size={16} /> Son sifarişlər</h3>
      <p className="mt-1 text-xs text-slate-600">
        {isError ? 'Sifariş göstəricisi hazırda əlçatan deyil.'
          : data ? `Son 24 saatda ${data.confirmedOrders24h} təsdiqlənmiş sifariş` : 'Sifarişlər yoxlanılır…'}
      </p>
    </section>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 BASKET ITEM CARD
// ═══════════════════════════════════════════════════════════════════
const BasketItemCard = ({
  item,
  onDecrease,
  onIncrease,
  onRemove,
}: {
  item: {
    type: 'basket' | 'product';
    name: string;
    image: string;
    variant?: string;
    qty: number;
    price: number;
    originalPrice?: number;
    stock: number;
    contents?: string[];
    extras?: string[];
    contentCount?: number;
    customConfig?: BasketCustomConfig;
  };
  onDecrease: () => void;
  onIncrease: () => void;
  onRemove: () => void;
}) => {
  const [expanded, setExpanded] = useState(false);
  const hasContents = item.contents && item.contents.length > 0;
  const hasExtras = item.extras && item.extras.length > 0;
  const customConfig = item.customConfig || {};

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      className="bg-store-surface rounded-2xl border-2 border-store-line shadow-sm hover:shadow-xl hover:border-store-line transition-all duration-300 overflow-hidden"
    >
      <div className="flex gap-3 sm:gap-4 p-3 sm:p-4">
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-gradient-to-br from-gray-50 to-gray-100 flex-shrink-0">
          <Image
            src={item.image || '/placeholder.jpg'}
            alt={item.name}
            fill
            sizes="112px"
            className="object-cover"
          />
          {item.type === 'basket' && (
            <motion.div
              animate={{ scale: [1, 1.05, 1] }}
              transition={{ duration: 2, repeat: Infinity }}
              className="absolute top-2 left-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[9px] sm:text-[10px] font-black px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full flex items-center gap-0.5 sm:gap-1 shadow-lg"
            >
              <Gift className="w-2.5 h-2.5 sm:w-3 sm:h-3" /> SƏBƏT
            </motion.div>
          )}
        </div>

        <div className="flex-1 min-w-0 flex flex-col justify-between">
          <div>
            <h3 className="font-black text-gray-900 truncate text-base sm:text-lg">
              {item.name}
            </h3>
            {item.variant && (
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                {item.variant}
              </p>
            )}

            {item.type === 'basket' && (
              <div className="flex items-center flex-wrap gap-1.5 mt-1.5">
                {(item.contentCount ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 text-[9px] sm:text-[10px] font-black px-2 py-0.5 rounded-full border border-store-line">
                    <Box className="w-2.5 h-2.5" />
                    {item.contentCount} məhsul
                  </span>
                )}
                {customConfig.themeLabel && (
                  <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 text-[9px] sm:text-[10px] font-black px-2 py-0.5 rounded-full border border-amber-200">
                    <Wand2 className="w-2.5 h-2.5" />
                    {customConfig.themeLabel}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-end justify-between mt-2 gap-2">
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl sm:text-2xl font-black text-emerald-600">
                  {item.price.toFixed(2)} ₼
                </span>
                {item.originalPrice && item.originalPrice > item.price && (
                  <span className="text-xs sm:text-sm text-gray-400 line-through">
                    {item.originalPrice.toFixed(2)} ₼
                  </span>
                )}
              </div>
              <p className="text-[10px] sm:text-xs text-gray-500 font-bold mt-0.5">
                {item.qty} × {item.price.toFixed(2)} ₼
              </p>
            </div>

            <QuantityControl
              qty={item.qty}
              onDecrease={onDecrease}
              onIncrease={onIncrease}
              onRemove={onRemove}
              max={Math.min(100, item.stock ?? 0)}
            />
          </div>
        </div>
      </div>

      {item.type === 'basket' && (hasContents || hasExtras) && (
        <div className="border-t border-amber-100 bg-gradient-to-r from-amber-50/50 to-orange-50/30">
          <button
            onClick={() => setExpanded(!expanded)}
            className="w-full px-3 sm:px-4 py-2.5 flex items-center justify-between text-xs font-black text-amber-900 hover:bg-amber-100/50 transition"
          >
            <span className="flex items-center gap-1.5">
              <Box className="w-3.5 h-3.5" />
              Səbətin tərkibi
              {hasContents && ` (${item.contents?.length ?? 0} məhsul)`}
              {hasExtras && ` + ${item.extras?.length ?? 0} hədiyyə`}
            </span>
            {expanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          <AnimatePresence>
            {expanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="px-3 sm:px-4 pb-3 space-y-2">
                  {hasContents && (
                    <div>
                      <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-amber-800 mb-1.5 flex items-center gap-1">
                        <Package className="w-3 h-3" /> Məhsullar
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {item.contents?.map((content, i) => (
                          <span
                            key={i}
                            className="text-[10px] sm:text-xs bg-store-surface text-amber-700 px-2 py-1 rounded-md border border-amber-200/50 font-semibold"
                          >
                            ✓{' '}
                            {content}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {hasExtras && (
                    <div>
                      <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-purple-800 mb-1.5 flex items-center gap-1">
                        <Gift className="w-3 h-3" /> Hədiyyələr
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {item.extras?.map((extra, i) => (
                          <span
                            key={i}
                            className="text-[10px] sm:text-xs bg-purple-50 text-purple-700 px-2 py-1 rounded-md border border-purple-200 font-semibold"
                          >
                            🎁{' '}
                            {extra}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </motion.div>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 MAIN CART PAGE
// ═══════════════════════════════════════════════════════════════════
export default function CartPage() {
  const checkoutAttempt = useRef<{ fingerprint: string; id: string } | null>(null);
  const orderInFlight = useRef(false);
  const hasHydrated = useHasHydrated();
  const cart = useApp(state => state.cart);
  const products = useApp(state => state.products);
  const removeCartItem = useApp(state => state.removeCartItem);
  const updateCartItemQty = useApp(state => state.updateCartItemQty);
  const productPriceNow = useApp(state => state.productPriceNow);
  const clearCart = useApp(state => state.clearCart);
  const addToCart = useApp(state => state.addToCart);
  const notifyOnAdd = useApp(state => state.storefrontConfig.showAddToCartNotification !== false);
  const minOrderCfg = useApp(state => state.storefrontConfig.minimumOrderAmount);
  const freeShipThreshold = useApp(state => state.storefrontConfig.freeShippingThreshold);
  const { isAuthenticated, user, hasHydrated: sessionReady } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const queryClient = useQueryClient();

  const basketItems = useBasketStore((state) => state.items);
  const removeBasketItem = useBasketStore((state) => state.removeItem);
  const updateBasketQty = useBasketStore((state) => state.updateQuantity);
  const clearBasketItems = useBasketStore((state) => state.clearItems);

  const availability = useCartAvailability(hasHydrated && (cart.length > 0 || basketItems.length > 0));
  const unavailable = availability.missingProductIds.length > 0 || availability.missingBasketIds.length > 0 ||
    cart.some(item => {
      const product = availability.data?.products.find(p => p.id === item.productId);
      if (!product) return true;
      const offer = productOffer(product, item.variantId && item.variantId !== 'default' ? item.variantId : undefined);
      return !offer.available || item.qty > offer.stock;
    }) || basketItems.some(item => item.quantity > item.stock || item.stock <= 0);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [receipt, setReceipt] = useState<OrderOverview>();

  const productCartTotal = useMemo(
    () =>
      cart.reduce((sum, c) => {
        const p = products.find((x) => x.id === c.productId);
        const v =
          p ? productOffer(p, c.variantId && c.variantId !== 'default' ? c.variantId : undefined).variant : undefined;
        if (!p || !v) return sum;
        return sum + productPriceNow(p, v) * c.qty;
      }, 0),
    [cart, products, productPriceNow]
  );

  const basketTotal = useMemo(
    () => basketItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [basketItems]
  );

  const total = productCartTotal + basketTotal;

  // Admin ayarları: minimum sifariş + pulsuz çatdırılma həddi
  const minOrderAmount = minOrderCfg?.enabled ? minOrderCfg.amount ?? 0 : 0;
  const belowMinimum = minOrderAmount > 0 && total < minOrderAmount;

  const totalSavings = useMemo(() => {
    let saved = 0;
    cart.forEach((c) => {
      const p = products.find((x) => x.id === c.productId);
      const v =
        p ? productOffer(p, c.variantId && c.variantId !== 'default' ? c.variantId : undefined).variant : undefined;
      if (!p || !v) return;
      const basePrice = v.price
        ? Number(v.price)
        : p.basePrice
        ? Number(p.basePrice)
        : productPriceNow(p, v);
      const currentPrice = productPriceNow(p, v);
      if (basePrice > currentPrice) {
        saved += (basePrice - currentPrice) * c.qty;
      }
    });
    basketItems.forEach((bi) => {
      if (bi.originalPrice && bi.originalPrice > bi.price) {
        saved += (bi.originalPrice - bi.price) * bi.quantity;
      }
    });
    return saved;
  }, [cart, products, productPriceNow, basketItems]);

  const wantsCheckout = hasHydrated && sessionReady && searchParams.get('openCheckout') === '1';
  const [checkoutLinkHandled, setCheckoutLinkHandled] = useState(false);
  if (checkoutLinkHandled !== wantsCheckout) {
    setCheckoutLinkHandled(wantsCheckout);
    if (wantsCheckout && isAuthenticated) setShowCheckoutModal(true);
  }

  useEffect(() => {
    if (!wantsCheckout) return;
    if (!isAuthenticated) {
      router.replace(`/signup?callbackUrl=${encodeURIComponent('/cart?openCheckout=1')}`);
      return;
    }
    const newParams = new URLSearchParams(searchParams.toString());
    newParams.delete('openCheckout');
    router.replace(newParams.size ? `${pathname}?${newParams}` : pathname, { scroll: false });
  }, [wantsCheckout, searchParams, isAuthenticated, pathname, router]);

  const productCartItems = useMemo(() => {
    if (!hasHydrated || !products.length) return [];
    return cart
      .map((c) => {
        const p = products.find((x) => x.id === c.productId);
        const v =
          p ? productOffer(p, c.variantId && c.variantId !== 'default' ? c.variantId : undefined).variant : undefined;
        if (!p || !v) return {
          id: `${c.productId}_${c.variantId || 'default'}`, type: 'product' as const,
          name: p?.name ?? (availability.isPending ? 'Məhsul yüklənir…' : 'Məhsul artıq satışda deyil'), qty: c.qty, price: 0, originalPrice: 0,
          variant: availability.isPending ? undefined : 'Satışda deyil', image: '/placeholder.jpg', stock: 0,
          productId: c.productId, variantId: c.variantId ?? 'default',
        };
        const price = productPriceNow(p, v);
        const originalPrice = v.price
          ? Number(v.price)
          : p.basePrice
          ? Number(p.basePrice)
          : price;
        return {
          id: `${c.productId}_${c.variantId || 'default'}`,
          type: 'product' as const,
          name: p.name,
          qty: c.qty,
          price,
          originalPrice,
          variant: v.isDefault ? undefined : v.name,
          image: resolveImageUrl(p.images?.[0] || p.image, '/placeholder.jpg'),
          stock: v.stock ?? 0,
          productId: c.productId,
          variantId: v.id ?? 'default',
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [hasHydrated, cart, products, productPriceNow, availability.isPending]);

  const basketCartItems = useMemo(
    () =>
      basketItems.map((item) => ({
        id: item.cartItemId,
        type: 'basket' as const,
        name: item.basketName,
        variant: item.variantName,
        qty: item.quantity,
        price: item.price,
        image: resolveImageUrl(item.image, '/placeholder.jpg'),
        stock: item.stock,
        basketId: item.basketId,
        variantId: item.variantId,
        contents: item.contents,
        extras: item.extras,
        contentCount: item.contentCount,
        customConfig: item.customConfig,
        originalPrice: item.originalPrice,
        discountPercent: item.discountPercent,
      })),
    [basketItems]
  );

  const allItems = [...productCartItems, ...basketCartItems];
  const itemCount = allItems.reduce((sum, i) => sum + i.qty, 0);

  const checkoutItems = useMemo(() => {
    // ─── Product items ────────────────────────────────────────
    const productOrderItems = cart.flatMap((c) => {
      const p = products.find((x) => x.id === c.productId);
      if (!p) return [];
      const v =
        p ? productOffer(p, c.variantId && c.variantId !== 'default' ? c.variantId : undefined).variant : undefined;
      if (!v) return [];
      const variantId: string = v?.id ?? 'default';
      return {
        type: 'product' as const,
        productId: c.productId,
        variantId,
        productName: p.name,
        variantName: v.name,
        qty: c.qty,
        unit: null,
      };
    });

    // ─── Basket items ────────────────────────────────────────
    const basketOrderItems = basketItems.map((bi) => {
      const isCustomBasket =
        bi.basketId?.startsWith('custom-') ||
        bi.variantId?.startsWith('custom-');

      return {
        type: 'basket' as const,
        basketId: isCustomBasket ? null : bi.basketId,
        basketVariantId: isCustomBasket ? null : bi.variantId || null,
        basketName: bi.basketName,
        basketVariantName: bi.variantName,
        qty: bi.quantity,
        unit: 'səbət',
        contents: bi.contents || [],
        extras: bi.extras || [],
        customConfig: isCustomBasket ? bi.customConfig : undefined,
      };
    });
    return [...productOrderItems, ...basketOrderItems];
  }, [cart, products, basketItems]);
  const checkoutItemsReady = checkoutItems.length > 0 && checkoutItems.length === cart.length + basketItems.length;
  const basketQuote = useQuery({
    queryKey: ['basket-price', user?.id, checkoutItems],
    enabled: isAuthenticated && Boolean(user?.id) && availability.isSuccess && !unavailable && checkoutItemsReady,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/orders?quote=basket', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: checkoutItems }), signal,
      });
      if (!response.ok) throw new Error('Endirim hesablanmadı');
      return response.json() as Promise<{
        subtotal: number;
        discount: number;
        introOffer?: { remaining: number; limit: number; percent: number; freeDeliveryMin: number };
      }>;
    },
    staleTime: 15_000,
    retry: false,
  });
  const basketPrice = basketQuote.data;
  const money = (cents: number) => `${(cents / 100).toFixed(2)} ₼`;

  const handleOpenCheckout = useCallback(() => {
    if (!isAuthenticated) {
      router.push(
        `/signup?callbackUrl=${encodeURIComponent('/cart?openCheckout=1')}`
      );
    } else {
      setShowCheckoutModal(true);
    }
  }, [isAuthenticated, router]);

  const handleQuickAdd = useCallback(
    (productId: string) => {
      const p = products.find((x) => x.id === productId);
      if (!p) return;
      const offer = productOffer(p);
      const added = offer.available ? addToCart(productId, offer.variant?.id, 1, p) : 0;
      showCartAddition(p.name, offer.variant?.name, added, 1, notifyOnAdd);
    },
    [products, addToCart, notifyOnAdd]
  );

  const handlePlaceOrder = useCallback(
    async (customerInfo: PlaceOrderPayload, expectedPrice?: CheckoutPrice): Promise<CheckoutPrice | undefined> => {
      if (!expectedPrice && (!availability.isSuccess || availability.isFetching)) {
        throw new Error('Qiymət və stok yoxlamasının tamamlanmasını gözləyin');
      }
      if (!expectedPrice && unavailable) {
        throw new Error('Satışda olmayan və ya stokdan artıq məhsulları səbətdə düzəldin');
      }
      if (!checkoutItemsReady) throw new Error('Səbətdəki məhsullar yüklənmədi');
      const customerFullName =
        `${customerInfo.firstName || ''} ${customerInfo.lastName || ''}`.trim();

      const customerPhone = customerInfo.phone?.trim();
      if (!customerPhone || customerPhone.length < 9) {
        toast.error('Düzgün telefon nömrəsi daxil edin');
        throw new Error('Telefon nömrəsi etibarsızdır');
      }

      // ─── Order data ──────────────────────────────────────────
      const orderData = {
        customerName: customerFullName || 'Anonim Müştəri',
        customerPhone,
        deliveryAddress: customerInfo.deliveryAddress,
        paymentMethod: customerInfo.paymentMethod ?? 'CASH_ON_DELIVERY',
        customerNotes: customerInfo.note || null,
        items: checkoutItems,
        deliveryMethod: customerInfo.deliveryMethod,
        pickupDate: customerInfo.pickupDate,
        pickupTime: customerInfo.pickupTime,
        pickupTimeSlot: customerInfo.pickupTimeSlot,
        pickupSlotId: customerInfo.pickupSlotId,
      };

      if (orderInFlight.current) {
        throw new Error('Sifariş artıq göndərilir — xahiş edirik gözləyin');
      }
      orderInFlight.current = true;
      try {
        const fingerprint = JSON.stringify(orderData);
        if (!checkoutAttempt.current || checkoutAttempt.current.fingerprint !== fingerprint) {
          checkoutAttempt.current = { fingerprint, id: browserUuid() };
        }

        // 30s timeout — asılı qalan sorğu sonsuza qədər "göndərilir" vəziyyətində qalmır
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30_000);
        let response: Response;
        try {
          response = await fetch(expectedPrice ? '/api/orders' : '/api/orders?quote=1', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...orderData, id: checkoutAttempt.current!.id, expectedPrice }),
            credentials: 'include',
            signal: controller.signal,
          });
        } catch (fetchError) {
          if (fetchError instanceof DOMException && fetchError.name === 'AbortError') {
            throw new Error('Sorğu vaxtı aşdı. İnternet bağlantısını yoxlayıb yenidən cəhd edin — sifariş idempotentdir, dublikat yaranmayacaq.');
          }
          throw new Error('Şəbəkə xətası — serverə qoşulmaq mümkün olmadı. Yenidən cəhd edin.');
        } finally {
          clearTimeout(timeoutId);
        }

        // Non-JSON cavablar (500 HTML, proxy xətası) təhlükəsiz idarə olunur
        const data = await response.json().catch(() => null);
        if (!data || typeof data !== 'object') {
          throw new Error(`Serverdən gözlənilməz cavab (HTTP ${response.status}). Yenidən cəhd edin.`);
        }
        if (data.price && (response.ok || response.status === 409)) {
          if (!response.ok) toast.error(data.error);
          return checkoutPriceSchema.parse(data.price);
        }
        if (!response.ok) {
          throw new Error(
            (Array.isArray(data.details)
              ? data.details.map((issue: { message?: string }) => issue?.message).filter(Boolean).join(', ')
              : '')
            || data.error
            || 'Sifariş yaradıla bilmədi'
          );
        }
        const createdOrder = data.order;
        if (!createdOrder) throw new Error('Sifariş qeydə alına bilmədi.');

        checkoutAttempt.current = null;
        queryClient.invalidateQueries({ queryKey: ['orders'] });
        queryClient.invalidateQueries({ queryKey: ['basket-price'] });
        queryClient.invalidateQueries({ queryKey: ['account-orders'] });
        queryClient.invalidateQueries({ queryKey: ['account-analytics'] });
        window.dispatchEvent(new Event('orders-updated'));

        setReceipt(createdOrder);
        clearCart();
        clearBasketItems();
        setShowCheckoutModal(false);
        return undefined;
      } finally {
        orderInFlight.current = false;
      }
    },
    [
      checkoutItems,
      checkoutItemsReady,
      clearCart,
      clearBasketItems,
      queryClient,
      availability.isSuccess,
      availability.isFetching,
      unavailable,
    ]
  );

  if (receipt) {
    const fulfillment = fulfillmentSummary(receipt);
    return (
      <main className="mx-auto max-w-lg px-4 py-12">
        <section className="ui-panel space-y-5 p-store">
          <header className="space-y-2">
            <CheckCircle className="text-emerald-700" size={36} />
            <h1 className="text-2xl font-black text-store-ink">Sifarişiniz qeydə alındı</h1>
            <p className="text-sm text-slate-600">{receipt.pickupDate ? 'Mağazanın təsdiqi gözlənilir. Mağazaya getməzdən əvvəl sifarişin təhvilə hazır olduğunu hesabınızdan yoxlayın.' : 'Mağazanın təsdiqi gözlənilir. Sifarişin vəziyyətini hesabınızdan izləyə bilərsiniz.'}</p>
          </header>
          <dl className="space-y-2 rounded-ui-sm bg-ui-tint p-4 text-sm">
            <div className="flex justify-between gap-3"><dt>Sifariş nömrəsi</dt><dd className="font-bold">{receipt.orderNumber}</dd></div>
            <div className="flex justify-between gap-3"><dt>Yekun məbləğ</dt><dd className="font-bold">{Number(receipt.total).toFixed(2)} ₼</dd></div>
            <div><dt className="font-semibold">{fulfillment.label}</dt><dd>{fulfillment.detail}</dd></div>
          </dl>
          <div className="flex flex-wrap items-start gap-3">
            <Link href={`/account/orders#${receipt.id}`} className="storefront-buy-button inline-flex items-center px-4 py-2 font-semibold">Sifarişi izlə</Link>
            <OrderWhatsAppButton orderId={receipt.id} />
          </div>
        </section>
      </main>
    );
  }

  if (!hasHydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-store-canvas">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
          className="w-16 h-16 border-4 border-emerald-500 border-t-transparent rounded-full"
        />
      </div>
    );
  }

  if (!cart.length && !basketItems.length) {
    return (
      <div className="min-h-screen bg-store-canvas">
        <div className="max-w-2xl mx-auto px-4 py-20">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center"
          >
            <motion.div
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 3, repeat: Infinity }}
              className="inline-block"
            >
              <div className="w-32 h-32 mx-auto mb-8 bg-gradient-to-br from-emerald-100 to-amber-100 rounded-full flex items-center justify-center relative">
                <ShoppingCart className="w-16 h-16 text-emerald-400" />
                <motion.div
                  animate={{ scale: [1, 1.2, 1], rotate: [0, 15, -15, 0] }}
                  transition={{ duration: 3, repeat: Infinity }}
                  className="absolute -top-2 -right-2 w-10 h-10 bg-amber-400 rounded-full flex items-center justify-center shadow-lg"
                >
                  <Sparkles className="w-5 h-5 text-white" />
                </motion.div>
              </div>
            </motion.div>
            <h1 className="text-4xl font-black text-gray-900 mb-4">
              Səbətiniz boşdur
            </h1>
            <p className="text-lg text-gray-600 mb-8">
              Təzə kənd məhsullarımızı kəşf edin və süfrənizi zənginləşdirin
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link href="/products">
                <Button
                  variant="primary"
                  className="px-8 py-4 text-lg w-full sm:w-auto"
                >
                  <ShoppingCart className="w-5 h-5 mr-2" /> Məhsullara bax
                </Button>
              </Link>
              <Link href="/baskets/build">
                <Button
                  variant="secondary"
                  className="px-8 py-4 text-lg w-full sm:w-auto"
                >
                  <Gift className="w-5 h-5 mr-2" /> Hədiyyə səbəti hazırla
                </Button>
              </Link>
            </div>

            <BasketCampaign image="ingredients" className="mt-10 text-left" />
            <div className="mt-12 max-w-md mx-auto">
              <GuaranteeSeal />
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-store-canvas">

      {/* HEADER */}
      <div className="sticky top-0 z-40 bg-store-surface/90 backdrop-blur-xl border-b-2 border-store-line shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link
                href="/products"
                className="p-2 hover:bg-emerald-50 rounded-xl transition-colors"
              >
                <ArrowLeft className="w-5 h-5 text-gray-600" />
              </Link>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-gray-900 flex items-center gap-2 flex-wrap">
                  Səbətim
                  <span className="text-xs sm:text-sm font-bold text-emerald-600 bg-emerald-100 px-2.5 py-1 rounded-full">
                    {itemCount} məhsul
                  </span>
                  <LiveViewerTicker />
                </h1>
                <p className="text-sm text-gray-500 mt-0.5">
                  {total.toFixed(2)} ₼ məbləğ
                </p>
              </div>
            </div>
            <Button
              onClick={() => {
                clearCart();
                clearBasketItems();
                toast.success('Səbət təmizləndi', { icon: '🧹' });
              }}
              variant="ghost"
              className="text-sm text-red-500 hover:text-red-600 hover:bg-red-50"
            >
              <Trash2 className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Təmizlə</span>
            </Button>
          </div>
        </div>
      </div>

      {/* CONTENT */}
      <div className="max-w-7xl mx-auto px-4 py-6 space-y-4">
        {(availability.isError || unavailable || availability.isFetching) && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-ui border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>{availability.isFetching ? 'Qiymət və stok yoxlanılır…' : availability.isError
              ? 'Cari qiymət və stoku yoxlamaq mümkün olmadı.'
              : 'Bəzi seçimlər stokda deyil və ya miqdarı qalıqdan çoxdur. Səbətdəki miqdarı dəyişin və ya həmin seçimi çıxarın.'}</span>
            {availability.isError && (
              <button type="button" onClick={() => void availability.refetch()} className="font-semibold underline">Yenidən yoxla</button>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-ui border border-ui-line bg-ui-surface px-4 py-3">
          <p className="text-sm font-semibold text-ui-ink">{allItems.length} seçim · {itemCount} ədəd</p>
          <Link href="/products" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-store-brand">
            Alış-verişə davam et <ChevronRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        <UrgencyBanner />
        {minOrderAmount > 0 && (
          <MinimumOrderNotice subtotal={total} amount={minOrderAmount} message={minOrderCfg?.message} />
        )}
        <FreeDeliveryProgress subtotal={total} threshold={freeShipThreshold} />
        <TrustBadgesRow />
        <SocialFollow compact />

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <GuaranteeSeal />
              <div className="bg-gradient-to-br from-amber-50 to-orange-50 border-2 border-amber-200 rounded-2xl p-4 flex flex-col justify-center">
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-800 mb-1">
                  Məhsul endirimləri
                </p>
                <p className="text-2xl font-black text-amber-900">
                  {totalSavings.toFixed(2)} ₼
                </p>
                <p className="text-[10px] text-amber-700 font-semibold mt-1">
                  Endirimlərdən qazandığınız məbləğ
                </p>
              </div>
            </div>

            <SocialProof />

            <AbandonedCartNotice itemCount={itemCount} />

            <AnimatePresence>
              {allItems.map((item) => (
                <BasketItemCard
                  key={item.id}
                  item={item}
                  onDecrease={() => {
                    if (item.type === 'product') {
                      updateCartItemQty(
                        item.productId!,
                        item.variantId,
                        item.qty - 1
                      );
                    } else {
                      updateBasketQty(
                        item.basketId!,
                        item.variantId,
                        item.qty - 1
                      );
                    }
                  }}
                  onIncrease={() => {
                    if (item.type === 'product') {
                      updateCartItemQty(
                        item.productId!,
                        item.variantId,
                        item.qty + 1
                      );
                    } else {
                      updateBasketQty(
                        item.basketId!,
                        item.variantId,
                        item.qty + 1
                      );
                    }
                  }}
                  onRemove={() => {
                    if (item.type === 'product') {
                      removeCartItem(item.productId!, item.variantId);
                    } else {
                      removeBasketItem(item.basketId!, item.variantId);
                    }
                  }}
                />
              ))}
            </AnimatePresence>

            <QuickAddProducts products={products} onAdd={handleQuickAdd} />

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { icon: Truck, label: 'Sürətli çatdırılma', desc: '24-48 saat' },
                { icon: Shield, label: 'Keyfiyyət zəmanəti', desc: '100% təbii' },
                { icon: Award, label: 'Sertifikatlı', desc: 'Lab təsdiqli' },
                { icon: Heart, label: 'Müştəri sevgisi', desc: '24/7 dəstək' },
              ].map((item, i) => (
                <motion.div
                  key={i}
                  whileHover={{ y: -3 }}
                  className="bg-store-surface rounded-xl p-3 border-2 border-store-line hover:border-store-line text-center shadow-sm transition"
                >
                  <div className="w-9 h-9 mx-auto mb-1.5 bg-emerald-100 rounded-lg flex items-center justify-center">
                    <item.icon className="w-4 h-4 text-emerald-600" />
                  </div>
                  <p className="text-[10px] font-black text-gray-800">
                    {item.label}
                  </p>
                  <p className="text-[9px] text-gray-500">{item.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-1">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="ui-panel p-store sticky top-24"
            >
              <h2 className="text-lg font-black text-gray-900 mb-4 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-600" />
                Sifariş Xülasəsi
              </h2>

              {totalSavings > 0 && (
                <div className="mb-3">
                  <SavingsBadge saved={totalSavings} />
                </div>
              )}

              <div className="space-y-2 mb-4 max-h-48 overflow-y-auto pr-1">
                {allItems.map((item) => (
                  <div key={item.id} className="flex items-center gap-2 text-xs">
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-gray-800 truncate">
                        {item.name}
                      </p>
                      <p className="text-[10px] text-gray-500">
                        {item.qty} × {item.price.toFixed(2)} ₼
                      </p>
                    </div>
                    <p className="font-black text-gray-900 whitespace-nowrap">
                      {(item.price * item.qty).toFixed(2)} ₼
                    </p>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5 pt-3 border-t-2 border-store-line">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500 font-semibold">
                    Məhsul cəmi
                  </span>
                  <span className="font-bold">{basketPrice ? money(basketPrice.subtotal) : `${total.toFixed(2)} ₼`}</span>
                </div>
                {basketPrice && basketPrice.discount > 0 ? (
                  <div className="rounded-2xl bg-store-dark p-4 text-store-on-dark">
                    <div className="flex items-center justify-between gap-3 text-xs font-semibold text-store-on-dark">
                      <span className="flex items-center gap-2"><Gift size={16} /> İlk {basketPrice.introOffer?.limit ?? 3} sifarişə {basketPrice.introOffer?.percent ?? 10}% endirim{basketPrice.introOffer && basketPrice.introOffer.remaining > 0 ? ` · ${basketPrice.introOffer.remaining} qalıb` : ''}</span>
                      <span>−{money(basketPrice.discount)}</span>
                    </div>
                    <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-store-on-dark/25 pt-3">
                      <span className="text-xs">Endirimli məhsul cəmi</span>
                      <span className="whitespace-nowrap"><del className="mr-2 text-xs text-store-on-dark">{money(basketPrice.subtotal)}</del><strong className="text-lg">{money(basketPrice.subtotal - basketPrice.discount)}</strong></span>
                    </div>
                  </div>
                ) : !isAuthenticated ? (
                  <p className="text-xs text-gray-600">İlk sifarişlərinizə endirim və pulsuz çatdırılma imkanı var. Endirimi görmək üçün hesabınıza daxil olun.</p>
                ) : basketQuote.isFetching ? (
                  <p className="text-xs text-gray-600">Endirim yoxlanılır…</p>
                ) : basketQuote.isError && (
                  <button type="button" onClick={() => void basketQuote.refetch()} className="text-xs text-emerald-800 underline">Endirimi yenidən yoxla</button>
                )}
                {isAuthenticated && basketPrice?.introOffer && basketPrice.introOffer.remaining > 0 && basketPrice.discount === 0 && (
                  <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-100 px-3 py-2 text-[11px] font-semibold text-emerald-800">
                    <Gift size={14} className="shrink-0" />
                    İlk {basketPrice.introOffer.limit} çatdırılmış sifarişinizə {basketPrice.introOffer.percent}% endirim
                    {basketPrice.introOffer.freeDeliveryMin > 0 ? ` və ${basketPrice.introOffer.freeDeliveryMin} ₼-dən yuxarıda pulsuz çatdırılma` : ' və pulsuz çatdırılma'} qalır
                  </div>
                )}
                <p className="text-xs text-gray-600">Çatdırılma haqqı ünvan və ya təhvil üsulu seçildikdə göstərilir.</p>

              </div>

              <Button
                onClick={handleOpenCheckout}
                disabled={belowMinimum}
                title={belowMinimum ? `Minimum sifariş: ${minOrderAmount.toFixed(2)} ₼` : undefined}
                variant="primary"
                className="storefront-buy-button w-full mt-5 py-4 text-base font-black relative overflow-hidden group disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <span className="relative flex items-center justify-center">
                  <Lock className="w-4 h-4 mr-2" />
                  {belowMinimum ? 'Minimum sifariş tamamlanmayıb' : 'Sifarişi Tamamla'}
                  <ChevronRight className="w-5 h-5 ml-1 group-hover:translate-x-1 transition-transform" />
                </span>
              </Button>

              <div className="mt-3">
                <PaymentMethods />
              </div>

              <Link
                href={`https://wa.me/994773676021?text=${encodeURIComponent(
                  'Salam, səbətim haqqında məlumat almaq istəyirəm'
                )}`}
                target="_blank"
                className="flex items-center justify-center gap-2 mt-3 text-xs text-gray-600 hover:text-emerald-600 transition-colors font-semibold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp ilə soruşun
              </Link>

              <div className="mt-4 p-3 bg-gradient-to-br from-store-tint to-store-surface rounded-xl border-2 border-store-line">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <div>
                    <p className="text-[11px] font-black text-emerald-800">
                      Təhlükəsiz Ödəniş
                    </p>
                    <p className="text-[9px] text-emerald-600 font-semibold">
                      Qapıda nağd və ya köçürmə ilə
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Mobil: yapışqan "Sifarişi Tamamla" paneli — xülasə kartı aşağıda
          qaldığı üçün CTA mobil-də itirdi; indi həmişə görünür */}
      <div className="h-[76px] lg:hidden" aria-hidden="true" />
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 px-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        <div className="rounded-2xl border border-store-line bg-store-surface/95 backdrop-blur-xl shadow-[0_-8px_30px_rgba(15,40,25,.14)] px-3.5 py-2.5 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500 leading-none">Yekun məbləğ</p>
            <p className="text-base font-black text-store-ink leading-tight truncate">
              {basketPrice ? money(basketPrice.subtotal - basketPrice.discount) : `${total.toFixed(2)} ₼`}
              {basketPrice && basketPrice.discount > 0 && (
                <span className="ml-1.5 text-[10px] font-bold text-emerald-700">−{money(basketPrice.discount)}</span>
              )}
            </p>
            <p className="text-[9px] text-gray-500 leading-tight">Çatdırılma ünvan seçiləndə hesablanır</p>
          </div>
          <button
            type="button"
            onClick={handleOpenCheckout}
            disabled={belowMinimum}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[.98] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-black px-4 py-3 shadow-lg shadow-emerald-600/25 transition-all"
          >
            <Lock className="w-3.5 h-3.5" />
            {belowMinimum ? 'Minimum çatmayıb' : 'Sifarişi Tamamla'}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {showCheckoutModal && (
          <HowItWorksModal
            open={showCheckoutModal}
            onClose={() => setShowCheckoutModal(false)}
            onPlaceOrder={handlePlaceOrder}
            cartItems={allItems}
            cartTotal={total}
            basketPrice={basketPrice}
          />
        )}
      </AnimatePresence>
    </div>
  );
}