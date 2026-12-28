'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from '@/lib/motion';
import {
  Minus,
  Plus,
  Trash2,
  Truck,
  PartyPopper,
  ShoppingBag,
  Shield,
  Heart,
  Lock,
  Flame,
  CircleDollarSign,
  Banknote,
  Landmark,
  Sparkles,
  Gift,
  Box,
  ChevronUp,
  ChevronDown,
  Package,
  Wand2,
  ShoppingCart,
  BadgeCheck,
  CheckCircle,
} from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { BasketCampaign } from '@/components/ui/organisms/BasketCampaign';
import { Button } from '@/components/atoms/button';
import { OrderAmounts } from '@/components/account/OrderAmounts';
import { OrderProgress } from '@/components/account/OrderProgress';
import { OrderWhatsAppButton } from '@/components/account/OrderWhatsAppButton';
import { RealActivityBadge, useStorefrontActivity } from '@/components/activity/StorefrontActivity';
import { fulfillmentSummary, isPickupOrder, paymentLabels, type OrderOverview } from '@/lib/commerce/order-view';
import { resolveImageUrl } from '@/utils/product';
import { deliveryProgress, STANDARD_DELIVERY_FEE } from '@/lib/commerce/rules';
import type { BasketCustomConfig } from '@/stores/basketStore';

// ═══════════════════════════════════════════════════════════════════
// 🧺 CART LINE ITEM — paylaşılan tip
// ═══════════════════════════════════════════════════════════════════
export interface CartLineItem {
  id: string;
  type: 'basket' | 'product';
  name: string;
  image: string;
  variant?: string;
  qty: number;
  variantId: string;
  price: number;
  originalPrice?: number;
  stock: number;
  contents?: string[];
  extras?: string[];
  contentCount?: number;
  customConfig?: BasketCustomConfig;
  productId?: string;
  basketId?: string;
}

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
  <div className="cart-quantity">
    <button
      onClick={qty > 1 ? onDecrease : onRemove}
      className={`h-11 w-11 flex items-center justify-center transition-all active:scale-95 ${
        qty > 1
          ? 'hover:bg-emerald-100 text-emerald-600'
          : 'hover:bg-red-100 text-red-500'
      }`}
      aria-label={qty > 1 ? 'Azalt' : 'Sil'}
    >
      {qty > 1 ? <Minus className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
    </button>
    <div className="cart-quantity-value">
      {qty}
    </div>
    <button
      onClick={onIncrease}
      disabled={max !== undefined && qty >= max}
      className="h-11 w-11 flex items-center justify-center hover:bg-emerald-100 transition-all text-emerald-600 disabled:opacity-40 active:scale-95"
      aria-label="Artır"
    >
      <Plus className="w-4 h-4" />
    </button>
  </div>
);

// ═══════════════════════════════════════════════════════════════════
// 🎯 FREE DELIVERY PROGRESS
// ═══════════════════════════════════════════════════════════════════
export const FreeDeliveryProgress = ({ subtotal, threshold }: { subtotal: number; threshold?: number }) => {
  const { remaining: remainingAmount, percent: currentPct } = deliveryProgress(subtotal, threshold);
  const remaining = Math.round(remainingAmount * 100);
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
          {currentPct < 100 && (
            <p className="text-[10px] font-semibold text-amber-800/80 mt-1.5">
              Təxmini çatdırılma: <strong>{STANDARD_DELIVERY_FEE.toFixed(2)} ₼</strong> — ünvan növünə görə dəqiqləşir
            </p>
          )}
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
export const MinimumOrderNotice = ({ subtotal, amount, message }: { subtotal: number; amount: number; message?: string }) => {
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
export const LiveViewerTicker = () => <RealActivityBadge scope="cart" />;

// ═══════════════════════════════════════════════════════════════════
// 🎯 TRUST BADGES ROW
// ═══════════════════════════════════════════════════════════════════
export const TrustBadgesRow = () => {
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
export const UrgencyBanner = () => {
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
export const SavingsBadge = ({ saved }: { saved: number }) => {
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
export const PaymentMethods = () => (
  <div className="flex items-center justify-center gap-2 flex-wrap">
    {[
      { icon: Banknote, label: 'Nağd' },
      { icon: Landmark, label: 'Köçürmə' },
    ].map((method, i) => (
      <div
        key={i}
        className="flex items-center gap-1 bg-slate-100 border border-ui-line rounded-lg px-2 py-1"
      >
        <method.icon className="w-3 h-3 text-slate-600" />
        <span className="text-xs font-semibold text-ui-ink">
          {method.label}
        </span>
      </div>
    ))}
  </div>
);

// ═══════════════════════════════════════════════════════════════════
// 🎯 ABANDONED CART NOTICE
// ═══════════════════════════════════════════════════════════════════
export const AbandonedCartNotice = ({ itemCount }: { itemCount: number }) => {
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
export const GuaranteeSeal = () => (
  <section className="ui-panel flex min-w-0 items-center gap-3 p-4">
    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-store-tint text-store-brand">
      <BadgeCheck size={24} aria-hidden="true" />
    </span>
    <div className="min-w-0">
      <h3 className="font-bold text-store-ink">Keyfiyyət zəmanəti</h3>
      <p className="text-sm text-store-muted">Keyfiyyətdən razı qalmasanız, pulunuzu qaytarırıq.</p>
    </div>
  </section>
);

// ═══════════════════════════════════════════════════════════════════
// 🎯 SOCIAL PROOF
// ═══════════════════════════════════════════════════════════════════
export const SocialProof = () => {
  const { data, isError } = useStorefrontActivity('cart');
  if (isError || !data || data.confirmedOrders24h <= 0) return null;
  return (
    <section className="ui-panel px-4 py-3">
      <h3 className="flex items-center gap-2 text-sm font-bold text-store-ink"><ShoppingCart size={16} /> Son sifarişlər</h3>
      <p className="mt-1 text-xs text-slate-600">
        {`Son 24 saatda ${data.confirmedOrders24h} təsdiqlənmiş sifariş`}
      </p>
    </section>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 BASKET ITEM CARD
// ═══════════════════════════════════════════════════════════════════
export const BasketItemCard = ({
  item,
  onDecrease,
  onIncrease,
  onRemove,
}: {
  item: CartLineItem;
  onDecrease: () => void;
  onIncrease: () => void;
  onRemove: () => void;
}) => {
  const [expanded, setExpanded] = useState(false);
  const hasContents = item.contents && item.contents.length > 0;
  const hasExtras = item.extras && item.extras.length > 0;
  const customConfig = item.customConfig || {};
  const outOfStock = item.stock <= 0;
  const isLowStock = item.stock > 0 && item.stock <= 5;
  const itemSavings = item.originalPrice && item.originalPrice > item.price
    ? (item.originalPrice - item.price) * item.qty
    : 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={`cart-line ui-panel overflow-hidden ${
        outOfStock ? 'border-red-200' : 'border-store-line hover:border-store-line'
      }`}
    >
      <div className="cart-line-main">
        <div className="cart-line-image">
          <Image
            src={item.image || '/placeholder.jpg'}
            alt={item.name}
            fill
            sizes="(max-width: 480px) 96px, 128px"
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

        <div className="cart-line-info">
          <div>
            <h3 className="cart-line-name">
              {item.name}
            </h3>
            {item.variant && (
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                {item.variant}
              </p>
            )}
            {outOfStock && (
              <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-black text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
                Stokda yoxdur — miqdarı azaldın və ya çıxarın
              </p>
            )}
            {isLowStock && (
              <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-black text-orange-600 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-full">
                <Flame className="w-2.5 h-2.5" /> Son {item.stock} ədəd qalıb
              </p>
            )}
            {itemSavings > 0 && (
              <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-black text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                −{itemSavings.toFixed(2)} ₼ qənaət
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

          <div className="cart-line-actions">
            <div>
              <div className="flex flex-wrap items-baseline gap-1.5">
                <span className="cart-line-price">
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
// 🧾 ORDER RECEIPT VIEW — sifariş təsdiq ekranı
// ═══════════════════════════════════════════════════════════════════
type ReceiptItem = {
  id: string;
  productName: string;
  variantName?: string | null;
  qty: number;
  priceAtOrder?: string | number | null;
  subtotal?: string | number | null;
  product?: { images?: { url: string; displayOrder?: number | null }[] | null } | null;
  basket?: { media?: { url: string; displayOrder?: number | null }[] | null } | null;
};

const receiptImage = (item: ReceiptItem): string | null => {
  const media = [...(item.product?.images ?? []), ...(item.basket?.media ?? [])]
    .filter(entry => typeof entry?.url === 'string' && entry.url.trim())
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  return media[0]?.url ?? null;
};

export const OrderReceiptView = ({ receipt }: { receipt: OrderOverview & { items?: ReceiptItem[] } }) => {
  const fulfillment = fulfillmentSummary(receipt);
  const pickup = isPickupOrder(receipt);
  const items = receipt.items ?? [];
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <section className="overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-sm">
        <header className="bg-emerald-950 p-6 text-white sm:p-9">
          <span className="mb-4 inline-flex rounded-full bg-emerald-800 p-3"><CheckCircle size={30} /></span>
          <h1 className="text-3xl font-bold sm:text-4xl">Sifarişiniz qeydə alındı</h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-emerald-100">Mağazanın təsdiqi gözlənilir. Sifarişin vəziyyətini hesabınızdan izləyə bilərsiniz.</p>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/20 p-3">
            <span className="font-semibold">{receipt.orderNumber}</span>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950">{paymentLabels[receipt.paymentStatus] ?? receipt.paymentStatus}</span>
          </div>
        </header>
        <div className="grid gap-5 p-5 sm:p-8">
          <OrderProgress compact dates={receipt} status={receipt.status} pickup={pickup} />
          <div className="rounded-xl border border-emerald-100 p-4 text-sm">
            <h2 className="font-bold">{fulfillment.label}</h2>
            <p className="mt-1 break-words text-slate-600">{fulfillment.detail}</p>
          </div>
          {items.length > 0 && (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100" aria-label="Sifarişin tərkibi">
              {items.map(item => {
                const image = receiptImage(item);
                return (
                  <li key={item.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                    <span className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                      {image
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={resolveImageUrl(image)} alt="" loading="lazy" className="h-full w-full object-cover" />
                        : <Package size={16} className="absolute inset-0 m-auto text-slate-300" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-slate-800">{item.productName}</span>
                      <span className="text-xs text-slate-500">{item.qty} ədəd{item.variantName ? ` · ${item.variantName}` : ''}</span>
                    </span>
                    {item.subtotal != null && <b className="shrink-0 text-slate-800">{Number(item.subtotal).toFixed(2)} ₼</b>}
                  </li>
                );
              })}
            </ul>
          )}
          <OrderAmounts order={receipt} pickup={pickup} />
          <div className="flex flex-wrap items-center gap-3">
            <Link href={`/account/orders#${receipt.id}`} className="storefront-buy-button inline-flex min-h-12 flex-1 items-center justify-center rounded-xl px-4 py-2 font-semibold">Sifarişi izlə</Link>
            <OrderWhatsAppButton orderId={receipt.id} />
          </div>
          <Link href="/products" className="text-center text-sm font-semibold text-emerald-800">Alış-verişə davam et</Link>
        </div>
      </section>
    </main>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🛒 EMPTY CART VIEW
// ═══════════════════════════════════════════════════════════════════
export const EmptyCartView = () => (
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
