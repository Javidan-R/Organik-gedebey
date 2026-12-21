// src/app/(storefront)/baskets/page.tsx
'use client';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useOfferQuantity } from '@/hooks/useOfferQuantity';
import { useCustomizeCatalogBasket } from '@/hooks/useCustomizeCatalogBasket';
import { BasketIdeasCatalog } from '@/components/ui/organisms/BasketIdeasCatalog';
import { BasketContentsModal } from '@/components/storefront/baskets/BasketContentsModal';
import { BasketCompareModal } from '@/components/storefront/baskets/BasketCompareModal';
import { basketComposition } from '@/lib/commerce/basket-composition';
import { farmBasketImages } from '@/data/basket-campaign';
import { basketOffer } from '@/lib/commerce/basket-offer';
import { RealActivityBadge } from '@/components/activity/StorefrontActivity';
import { BasketTestimonials } from '@/components/activity/BasketTestimonials';

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  motion, AnimatePresence, useScroll, useTransform,
  useMotionValue, useSpring,
} from '@/lib/motion';
import {
  ShoppingCart, Leaf, Sparkles, Check, Truck, Search, ShieldCheck, Heart,
  Gift, Package, Eye, Mountain, Trees, Droplets, Star, Award,
  SlidersHorizontal, Share2, MessageCircle, Send, Copy, ArrowRight, Box, Clock, Flame, HelpCircle, Scale, Percent,
  Crown, Trophy, Lightbulb, Rocket, Wallet,
  CircleDollarSign, MapPin, Moon, ChevronUp,
  ChevronDown, Grid3x3, List, Sun, Globe,
} from 'lucide-react';
import { useBasketStore } from '@/stores/basketStore';
import Image from '@/components/StorefrontImage';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { useBaskets } from '@/hooks/useBaskets';
import { useApp } from '@/lib/store';
import type { Basket } from '@/types/basket';

type BasketAddItem = Parameters<ReturnType<typeof useBasketStore.getState>['addItem']>[0];
import { formatCurrency, resolveImageUrl } from '@/utils/product';

// ═══════════════════════════════════════════════════════════════════
// 🎨 VISUAL CONSTANTS
// ═══════════════════════════════════════════════════════════════════
const WICKER_PATTERN_SVG = `data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 0h20v20H0V0zm20 20h20v20H20V20z' fill='%23d8cbb7' fill-opacity='0.25'/%3E%3Cpath d='M20 0h20v20H20V0zM0 20h20v20H0V20z' fill='%23c7b79e' fill-opacity='0.15'/%3E%3Cpath d='M0 10h40v2H0v-2zm0 20h40v2H0v-2zM10 0h2v40h-2V0zm20 0h2v40h-2V0z' fill='%23a89373' fill-opacity='0.1'/%3E%3C/svg%3E`;
const JUTE_FABRIC_SVG = `data:image/svg+xml,%3Csvg width='24' height='24' viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 0h12v12H0V0zm12 12h12v12H12V12z' fill='%239e8766' fill-opacity='0.08'/%3E%3Cpath d='M12 0h12v12H12V0zM0 12h12v12H0V12z' fill='%237a6444' fill-opacity='0.05'/%3E%3C/svg%3E`;

// ═══════════════════════════════════════════════════════════════════
// 🪝 HOOKS
// ═══════════════════════════════════════════════════════════════════
function use3DTiltSpring() {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const mouseXSpring = useSpring(x, { stiffness: 220, damping: 20 });
  const mouseYSpring = useSpring(y, { stiffness: 220, damping: 20 });
  const rotateX = useTransform(mouseYSpring, [-0.5, 0.5], ['10deg', '-10deg']);
  const rotateY = useTransform(mouseXSpring, [-0.5, 0.5], ['-10deg', '10deg']);
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      x.set((e.clientX - rect.left) / rect.width - 0.5);
      y.set((e.clientY - rect.top) / rect.height - 0.5);
    },
    [x, y]
  );
  const handleMouseLeave = useCallback(() => {
    x.set(0);
    y.set(0);
  }, [x, y]);
  return { handleMouseMove, handleMouseLeave, rotateX, rotateY };
}

function useWishlistStorage() {
  const [stored, setWishlist] = useLocalStorage<string[]>('basket-wishlist', []);
  const wishlist = Array.isArray(stored) ? stored : [];
  const toggle = useCallback((id: string) => {
    setWishlist(previous => {
      const items = Array.isArray(previous) ? previous : [];
      return items.includes(id) ? items.filter(value => value !== id) : [...items, id];
    });
  }, [setWishlist]);
  return { wishlist, toggle, isWishlisted: (id: string) => wishlist.includes(id) };
}

function useRecentBaskets(): string[] {
  const [ids] = useLocalStorage<string[]>('recent-baskets', []);
  return Array.isArray(ids) ? ids : [];
}

// ═══════════════════════════════════════════════════════════════════
// 🎭 FLOATING ELEMENTS
// ═══════════════════════════════════════════════════════════════════
const FloatingVillageElement = ({
  icon: Icon,
  delay,
  x,
  y,
}: {
  icon: React.ComponentType<{ className?: string }>;
  delay: number;
  x: string | number;
  y: string | number;
}) => (
  <div aria-hidden="true" className="yaylaq-basket-float fixed pointer-events-none select-none z-0 text-emerald-900/30"
    style={{ left: x, top: y, animationDelay: `${delay}s` }}>
    <Icon className="w-20 h-20" />
  </div>
);

// ═══════════════════════════════════════════════════════════════════
// 📊 LIVE VIEWER TICKER
// ═══════════════════════════════════════════════════════════════════
const LiveBasketViewerTicker = () => <RealActivityBadge scope="baskets" />;
const LiveBasketPurchasePopup = (_props: { baskets: Basket[] }) => <div className="flex justify-center"><RealActivityBadge scope="baskets" kind="orders" /></div>;

// ═══════════════════════════════════════════════════════════════════
// 💰 FREE DELIVERY PROGRESS
// ═══════════════════════════════════════════════════════════════════
const BasketFreeDeliveryProgress = ({
  cartSubtotal,
  threshold = 30,
}: {
  cartSubtotal: number;
  threshold?: number;
}) => {
  const diff = Math.max(0, threshold - cartSubtotal);
  const percent = Math.min(100, Math.round((cartSubtotal / threshold) * 100));
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-[2.5rem] border-2 border-[#D4C3A3] bg-[#F7F2E7] p-5 shadow-lg relative overflow-hidden"
      style={{ backgroundImage: `url("${WICKER_PATTERN_SVG}")` }}
    >
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs font-black text-slate-950 mb-3">
        <span className="flex items-center gap-2.5">
          <Truck className="w-5 h-5 text-emerald-700 animate-bounce" />
          {diff === 0 ? (
            <span className="text-emerald-900 font-extrabold text-sm">
              Təbriklər! <strong>PULSUZ Çatdırılma</strong> aktivdir! 🚚🌾
            </span>
          ) : (
            <span className="text-sm">
              Pulsuz çatdırılma üçün daha{' '}
              <strong className="text-emerald-900 text-base underline decoration-amber-500 decoration-2">
                {diff.toFixed(2)} ₼
              </strong>{' '}
              əlavə edin
            </span>
          )}
        </span>
        <span className="bg-emerald-800 text-white px-3.5 py-1 rounded-full text-xs font-black shadow-sm">
          {percent}%
        </span>
      </div>
      <div className="relative z-10 h-3 w-full bg-[#E5D7C0] rounded-full overflow-hidden p-0.5 border border-[#CFC0A6]">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-emerald-600 via-green-600 to-teal-600 shadow-sm"
          initial={{ width: 0 }}
          animate={{ width: `${percent}%` }}
          transition={{ duration: 1, ease: 'easeOut' }}
        />
      </div>
    </motion.div>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🧺 FLOATING CART DROPPER
// ═══════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════
// 🛡️ TRUST STRIP
// ═══════════════════════════════════════════════════════════════════
const TrustStrip = () => (
  <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-6">
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
      {[
        { icon: ShieldCheck, title: '100% Qatqısız', desc: 'Sertifikatlı kənd', color: 'emerald' },
        { icon: Truck, title: '24-48 Saat', desc: 'Soyuduculu nəqliyyat', color: 'amber' },
        { icon: Gift, title: 'Hədiyyə Həsir', desc: 'Xüsusi toxunma', color: 'rose' },
        { icon: Mountain, title: 'Yaylaq Mənbəyi', desc: '2200m yüksəklik', color: 'purple' },
      ].map((item, i) => {
        const colorClasses: Record<string, string> = {
          emerald: 'bg-emerald-100 border-emerald-300 text-emerald-900',
          amber: 'bg-amber-100 border-amber-300 text-amber-900',
          rose: 'bg-rose-100 border-rose-300 text-rose-900',
          purple: 'bg-purple-100 border-purple-300 text-purple-900',
        };
        return (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.08 }}
            whileHover={{ y: -4, scale: 1.02 }}
            className="p-4 sm:p-5 rounded-2xl bg-store-surface border-2 border-[#D4C3A3] shadow-sm hover:shadow-lg flex items-center gap-3 sm:gap-4 transition"
          >
            <div className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl border ${colorClasses[item.color]} flex items-center justify-center shrink-0`}>
              <item.icon className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-black text-slate-950">{item.title}</p>
              <p className="text-[10px] sm:text-[11px] text-slate-500 truncate font-bold mt-0.5">
                {item.desc}
              </p>
            </div>
          </motion.div>
        );
      })}
    </div>
  </section>
);

// ═══════════════════════════════════════════════════════════════════
// 💡 HOW IT WORKS
// ═══════════════════════════════════════════════════════════════════
const HowItWorksSection = () => (
  <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-16">
    <div className="text-center mb-8">
      <span className="inline-flex items-center gap-2 bg-amber-100 text-amber-900 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider mb-3">
        <Lightbulb className="w-3.5 h-3.5" /> Necə işləyir?
      </span>
      <h2 className="text-2xl sm:text-4xl font-black text-slate-950">
        3 Sadə Addımda Səbətiniz Hazır
      </h2>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
      {[
        { step: '1', icon: Search, title: 'Seçin', desc: 'Kataloqdan istədiyiniz hazır səbəti seçin', color: 'emerald' },
        { step: '2', icon: SlidersHorizontal, title: 'Fərdiləşdirin', desc: 'Tərkibi dəyişin və öz zövqünüzə uyğunlaşdırın', color: 'amber' },
        { step: '3', icon: Truck, title: 'Alın', desc: 'Sifariş verin, 24-48 saat ərzində qapınızda', color: 'rose' },
      ].map((s, i) => {
        const colorClasses: Record<string, string> = {
          emerald: 'from-emerald-500 to-teal-600',
          amber: 'from-amber-500 to-orange-600',
          rose: 'from-rose-500 to-pink-600',
        };
        return (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.15 }}
            className="relative p-6 rounded-3xl bg-store-surface border-2 border-[#D4C3A3] shadow-md hover:shadow-xl transition-all"
          >
            <div className={`absolute -top-4 left-6 w-10 h-10 rounded-full bg-gradient-to-br ${colorClasses[s.color]} text-white font-black text-lg flex items-center justify-center shadow-lg`}>
              {s.step}
            </div>
            <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${colorClasses[s.color]} text-white flex items-center justify-center shadow-md mb-4 mt-2`}>
              <s.icon className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-black text-slate-950 mb-1">{s.title}</h3>
            <p className="text-xs text-slate-600 font-medium leading-relaxed">{s.desc}</p>
          </motion.div>
        );
      })}
    </div>
  </section>
);

// ═══════════════════════════════════════════════════════════════════
// 🏷️ TRENDING BADGES
// ═══════════════════════════════════════════════════════════════════
const TrendingBadgesStrip = ({ baskets }: { baskets: Basket[] }) => {
  const stats = useMemo(() => {
    return {
      trending: baskets.filter((b) => b.trending).length || 12,
      premium: baskets.filter((b) => b.bestseller).length || 8,
      new: baskets.filter((b) => b.new).length || 5,
      bestseller: baskets.filter((b) => b.bestseller).length || 15,
      gift: baskets.filter((b) => b.source === 'custom').length || 22,
    };
  }, [baskets]);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-10">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {[
          { icon: Flame, label: 'Trend', count: stats.trending, color: 'bg-rose-100 text-rose-900 border-rose-300' },
          { icon: Crown, label: 'Premium', count: stats.premium, color: 'bg-amber-100 text-amber-900 border-amber-300' },
          { icon: Rocket, label: 'Yeni', count: stats.new, color: 'bg-blue-100 text-blue-900 border-blue-300' },
          { icon: Trophy, label: 'Bestseller', count: stats.bestseller, color: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
          { icon: Gift, label: 'Hədiyyəlik', count: stats.gift, color: 'bg-purple-100 text-purple-900 border-purple-300' },
        ].map((badge, i) => (
          <motion.span
            key={i}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.05 }}
            className={`inline-flex items-center gap-1.5 ${badge.color} border px-3 py-1.5 rounded-full text-[11px] font-black shadow-sm`}
          >
            <badge.icon className="w-3.5 h-3.5" />
            {badge.label}
            <span className="bg-white/60 px-1.5 py-0.5 rounded-full text-[10px]">{badge.count}</span>
          </motion.span>
        ))}
      </div>
    </section>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎉 OCCASION PICKER
// ═══════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════
// 💵 BUDGET FILTER — premium segmented control
// ═══════════════════════════════════════════════════════════════════
const BudgetFilter = ({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (budget: string) => void;
}) => {
  const budgets = [
    { key: 'all', label: 'Hamısı', icon: Sparkles },
    { key: 'under30', label: '<30 ₼', icon: CircleDollarSign },
    { key: '30-60', label: '30–60 ₼', icon: Wallet },
    { key: '60-100', label: '60–100 ₼', icon: Crown },
    { key: 'over100', label: '100 ₼+', icon: Trophy },
  ];
  return (
    <div
      role="group"
      aria-label="Büdcə aralığı"
      className="inline-flex max-w-full items-center gap-1 rounded-2xl border-2 border-[#D4C3A3] bg-[#EFE8DA] p-1.5 shadow-inner overflow-x-auto no-scrollbar"
    >
      {budgets.map((b) => {
        const isActive = selected === b.key;
        const Icon = b.icon;
        return (
          <motion.button
            key={b.key}
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => onSelect(b.key)}
            aria-pressed={isActive}
            className={`relative shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-black transition-colors duration-200 ${
              isActive
                ? 'bg-emerald-900 text-white shadow-md'
                : 'text-slate-600 hover:text-slate-950 hover:bg-white/70'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId="budget-active"
                className="absolute inset-0 rounded-xl bg-emerald-900"
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              />
            )}
            <Icon className="relative w-3.5 h-3.5" />
            <span className="relative">{b.label}</span>
          </motion.button>
        );
      })}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎴 BASKET CARD — UNIQUE ULTIMATE
// ═══════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════
function BasketCollectionPhoto() {
  return (
    <figure className="relative isolate m-0 aspect-[4/3] w-full overflow-hidden rounded-ui-lg border border-ui-line shadow-ui-raised">
      <Image src={farmBasketImages.wideFeast} alt="Yaşıl kənd həyətində çolpa, süd məhsulları, bal və tərəvəzlərlə dolu geniş həsir səbət"
        fill sizes="(min-width: 1280px) 600px, (min-width: 1024px) 50vw, 94vw"
        className="object-contain" fetchPriority="high" />
      <figcaption className="absolute inset-x-0 bottom-0 bg-store-dark/85 px-4 py-2 text-sm text-store-on-dark">
        Tərtibat nümunəsi · Məhsulları zövqünüzə görə seçin
      </figcaption>
    </figure>
  );
}

function BasketCardRustic3D({
  item,
  onAdd,
  onCustomize,
  customizing,
  isWishlisted,
  onWishlist,
  isComparing,
  onCompare,
}: {
  item: Basket;
  onAdd: (data: BasketAddItem, cardElement: HTMLElement | null) => void;
  onCustomize: (basket: Basket, variantId?: string) => Promise<boolean>;
  customizing: boolean;
  isWishlisted: boolean;
  onWishlist: () => void;
  isComparing: boolean;
  onCompare: () => void;
}) {
  const allProducts = useApp((s) => s.products);
  const storefrontConfig = useApp((s) => s.storefrontConfig);
  const wishlistEnabled = storefrontConfig?.enableWishlist !== false;
  const lowStockBadgeEnabled = storefrontConfig?.enableLowStockBadge !== false;
  const shareCfg = storefrontConfig?.socialSharing;
  const shareEnabled = shareCfg?.enabled !== false;
  const sharePlatforms = shareCfg?.platforms;
  const [selectedVariant, setSelectedVariant] = useState<string | undefined>(undefined);
  const [added, setAdded] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [showContents, setShowContents] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const shareRef = useRef<HTMLDivElement>(null);
  const { handleMouseMove, handleMouseLeave, rotateX, rotateY } = use3DTiltSpring();

  // Şəkil parallax — siçan mövqeyinə görə dərinlik effekti
  const pX = useMotionValue(0);
  const pY = useMotionValue(0);
  const pXS = useSpring(pX, { stiffness: 120, damping: 22 });
  const pYS = useSpring(pY, { stiffness: 120, damping: 22 });
  const parallaxX = useTransform(pXS, [-0.5, 0.5], [-14, 14]);
  const parallaxY = useTransform(pYS, [-0.5, 0.5], [-10, 10]);
  const handleImgMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pX.set((e.clientX - rect.left) / rect.width - 0.5);
    pY.set((e.clientY - rect.top) / rect.height - 0.5);
  }, [pX, pY]);
  const handleImgLeave = useCallback(() => { pX.set(0); pY.set(0); }, [pX, pY]);

  const offer = basketOffer(item, selectedVariant);
  const variantData = offer.variant;
  const unitPrice = offer.price;
  const [qty, setQty] = useOfferQuantity(item.id, variantData?.id, Math.min(100, offer.stock));
  const totalPrice = unitPrice * qty;
  const originalPrice = offer.originalPrice;
  const discount = offer.discountPercent;
  const stockLevel = offer.stock;
  const isLowStock = lowStockBadgeEnabled && stockLevel > 0 && stockLevel <= 5;
  const isOutOfStock = !offer.available;
  const imageUrl = resolveImageUrl(item.media?.[0], '/placeholder.png');

  const handleAddAction = useCallback(() => {
    if (isOutOfStock) {
      toast.error('Bu səbət stokda yoxdur');
      return;
    }
    const alreadyAdded = useBasketStore.getState().items.filter(line => line.basketId === item.id && line.variantId === variantData?.id).reduce((sum, line) => sum + line.quantity, 0);
    if (alreadyAdded + qty > Math.min(100, stockLevel)) {
      toast.error(`Bu paket üçün limit ${Math.min(100, stockLevel)} ədəddir. Səbətinizdə ${alreadyAdded} ədəd var.`);
      return;
    }
    onAdd(
      {
        basketId: item.id,
        variantId: variantData?.id || 'std',
        basketName: item.name,
        variantName: variantData?.variant || 'standard',
        description: item.description || '',
        origin: item.origin || 'Gədəbəy',
        price: unitPrice,
        originalPrice: originalPrice ?? undefined,
        discountPercent: discount,
        quantity: qty,
        image: imageUrl,
        stock: stockLevel,
        contents:
          variantData?.contents?.map((c) =>
            typeof c === 'string' ? c : c.content
          ) || [],
        extras:
          variantData?.extras?.map((e) =>
            typeof e === 'string' ? e : e.extra
          ) || [],
        customConfig: {
          basePrice: unitPrice,
          gifts: [],
          note: '',
        },
      },
      cardRef.current
    );
    setAdded(true);
    setTimeout(() => setAdded(false), 1600);
  }, [item, variantData, qty, unitPrice, originalPrice, discount, imageUrl, isOutOfStock, stockLevel, onAdd]);

  const handleShareClick = useCallback(
    async (platform: string) => {
      const slug = item.slug || item.id;
      const url =
        typeof window !== 'undefined'
          ? `${window.location.origin}/baskets/${slug}`
          : '';
      const text = `🌿 *${item.name}*\n💰 ${unitPrice.toFixed(2)} AZN\n🧺 ${url}`;
      try {
        if (platform === 'native') await navigator.share({ title: item.name, text, url });
        else if (platform === 'whatsapp')
          window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
        else if (platform === 'telegram')
          window.open(
            `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
            '_blank'
          );
        else if (platform === 'facebook')
          window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(text)}`, '_blank');
        else if (platform === 'copy') {
          await navigator.clipboard?.writeText(url);
          toast.success('Link kopyalandı! 📋');
        }
      } catch {}
      setShowShareMenu(false);
    },
    [item, unitPrice]
  );

  // Sosial paylaşım — admin ayarlarından platform seçimi
  const SHARE_ITEMS = [
    { platform: 'whatsapp', label: 'WhatsApp', icon: MessageCircle, cls: 'text-green-600', hover: 'hover:bg-emerald-50' },
    { platform: 'telegram', label: 'Telegram', icon: Send, cls: 'text-blue-500', hover: 'hover:bg-blue-50' },
    { platform: 'facebook', label: 'Facebook', icon: Globe, cls: 'text-[#1877F2]', hover: 'hover:bg-blue-50' },
    { platform: 'copy', label: 'Linki Kopyala', icon: Copy, cls: 'text-slate-600', hover: 'hover:bg-slate-50' },
  ] as const;
  const SHARE_PLATFORM_MAP: Record<string, string> = {
    whatsapp: 'whatsapp', telegram: 'telegram', facebook: 'facebook',
  };
  const visibleShareItems = !shareEnabled ? [] : SHARE_ITEMS.filter((s) => {
    const wanted = SHARE_PLATFORM_MAP[s.platform];
    return !wanted || !sharePlatforms?.length || sharePlatforms.includes(wanted);
  });

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (shareRef.current && !shareRef.current.contains(e.target as Node)) {
        setShowShareMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <motion.div
      ref={cardRef}
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-30px' }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className="group relative"
    >
      <motion.div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          transform: 'perspective(1200px)',
          rotateX: rotateX,
          rotateY: rotateY,
        }}
        className="relative bg-store-surface rounded-[3rem] overflow-hidden border-2 border-[#D9CBB5] shadow-2xl hover:shadow-[0_40px_80px_-15px_rgba(15,92,60,0.25)] transition-all duration-500 flex flex-col justify-between"
      >
        <div
          className="relative h-72 sm:h-80 overflow-hidden bg-[#F2EDE4]"
          style={{ backgroundImage: `url("${WICKER_PATTERN_SVG}")` }}
          onMouseMove={handleImgMove}
          onMouseLeave={handleImgLeave}
        >
          {!imageLoaded && (
            <div className="absolute inset-0 bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 animate-pulse" />
          )}
          <motion.div
            whileHover={{ scale: 1.08 }}
            transition={{ duration: 0.7 }}
            style={{ x: parallaxX, y: parallaxY, scale: 1.12 }}
            className="w-full h-full relative"
          >
            <Image
              src={imageUrl}
              alt={item.name}
              fill
              className="object-cover"
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              onLoad={() => setImageLoaded(true)}
              loading="lazy"
            />
          </motion.div>
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />

          {/* BADGES */}
          <div className="absolute top-4 left-4 flex flex-col gap-2 z-20">
            {discount > 0 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="bg-rose-600 text-white text-xs font-black px-3.5 py-1.5 rounded-full shadow-lg border border-rose-400 flex items-center gap-1"
              >
                <Percent className="w-3 h-3" /> -{discount}%
              </motion.span>
            )}
            {item.bestseller && (
              <span className="bg-amber-400 text-slate-950 text-[11px] font-black px-3 py-1 rounded-full shadow-lg flex items-center gap-1.5 uppercase tracking-wider">
                <Award className="w-3.5 h-3.5" /> Bestseller
              </span>
            )}
            {isLowStock && (
              <motion.span
                animate={{ scale: [1, 1.05, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="bg-red-600 text-white text-[10px] font-black px-2.5 py-1 rounded-full shadow-lg flex items-center gap-1"
              >
                <Flame className="w-3 h-3" /> Son {stockLevel}!
              </motion.span>
            )}
            {item.source === 'custom' && (
              <span className="bg-emerald-700 text-white text-[11px] font-black px-3 py-1 rounded-full shadow-lg flex items-center gap-1.5 uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" /> Fərdi
              </span>
            )}
          </div>

          {/* ACTIONS */}
          <div className="absolute top-4 right-4 z-30 flex flex-col gap-2">
            {shareEnabled && visibleShareItems.length > 0 && (
            <div ref={shareRef}>
              <motion.button
                whileHover={{ scale: 1.15 }}
                whileTap={{ scale: 0.9 }}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowShareMenu(!showShareMenu);
                }}
                className="w-10 h-10 rounded-full bg-white/95 backdrop-blur-md text-slate-800 flex items-center justify-center hover:bg-store-surface transition shadow-lg border border-white/50 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-emerald-900" />
              </motion.button>
              <AnimatePresence>
                {showShareMenu && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: 8 }}
                    className="absolute right-0 top-full mt-2 w-48 rounded-2xl bg-store-surface p-2.5 shadow-2xl border-2 border-[#D9CBB5] z-50 text-xs font-bold"
                  >
                    {visibleShareItems.map((s) => (
                      <button
                        key={s.platform}
                        onClick={() => handleShareClick(s.platform)}
                        className={`w-full flex items-center gap-2.5 p-2.5 ${s.hover} rounded-xl text-slate-800 transition`}
                      >
                        <s.icon className={`w-4 h-4 ${s.cls}`} /> {s.label}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            )}
            {wishlistEnabled && (
            <motion.button
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.9 }}
              type="button"
              onClick={onWishlist}
              className={`w-10 h-10 rounded-full backdrop-blur-md flex items-center justify-center transition shadow-lg border ${
                isWishlisted
                  ? 'bg-rose-500 text-white border-rose-400'
                  : 'bg-white/95 text-slate-800 hover:bg-store-surface border-white/50'
              }`}
            >
              <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
            </motion.button>
            )}
            <motion.button
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.9 }}
              type="button"
              onClick={onCompare}
              className={`w-10 h-10 rounded-full backdrop-blur-md flex items-center justify-center transition shadow-lg border ${
                isComparing
                  ? 'bg-amber-500 text-white border-amber-400'
                  : 'bg-white/95 text-slate-800 hover:bg-store-surface border-white/50'
              }`}
            >
              <Scale className="w-4 h-4" />
            </motion.button>
          </div>

          {/* NAME */}
          <div className="absolute bottom-4 left-4 right-4 text-white z-20">
            <span className="text-[11px] uppercase font-black tracking-wider text-amber-300 flex items-center gap-1.5">
              <Mountain className="w-3.5 h-3.5" /> {item.origin || 'Gədəbəy Dağları'}
            </span>
            <h3 className="text-2xl font-black leading-tight drop-shadow-md text-white mt-1 truncate">
              {item.name}
            </h3>
          </div>
        </div>

        <div className="p-6 sm:p-7 space-y-4 bg-store-surface">
          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed font-semibold">
            {item.description}
          </p>

          {/* VARIANTS */}
          {item.variants && item.variants.length > 1 && (
            <div className="space-y-2">
              <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider block">
                Paket:
              </span>
              <div className="flex gap-2 bg-[#FAF7F2] p-1.5 rounded-2xl border-2 border-[#E3D7C3]">
                {item.variants.map((v) => (
                  <motion.button
                    key={v.id}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={() => {
                      setSelectedVariant(v.id);
                      setQty(1);
                    }}
                    className={`flex-1 py-2 rounded-xl text-xs font-black uppercase transition-all shadow-sm ${
                      variantData?.id === v.id
                        ? 'bg-emerald-900 text-white shadow-md'
                        : 'text-slate-600 hover:text-slate-950 bg-white/60'
                    }`}
                  >
                    {v.variant}
                  </motion.button>
                ))}
              </div>
            </div>
          )}

          {/* CONTENTS — real product cards (paylaşılan helper) */}
          {(() => {
            const compRows = (item.products || []).filter(
              (comp) => !comp.basketVariantId || comp.basketVariantId === variantData?.id
            );
            const cards = basketComposition(item, variantData?.id, allProducts);
            if (cards.length === 0) return null;
            return (
              <div className="p-3.5 bg-gradient-to-br from-[#FAF7F2] to-[#F4EDDF] rounded-3xl border-2 border-[#E3D7C3] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                    <Box className="w-3.5 h-3.5 text-emerald-800" /> Tərkib · {compRows.length} növ
                  </span>
                  <span className="text-[9px] font-black uppercase tracking-widest text-emerald-800 bg-emerald-100/80 border border-store-line px-2 py-0.5 rounded-full">
                    {variantData?.variant || 'Paketi'}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {cards.slice(0, 4).map((c, idx) => (
                    <motion.div
                      key={c.key}
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ delay: idx * 0.06, type: 'spring', stiffness: 300, damping: 20 }}
                      title={`${c.name} — ×${c.qty}${c.origin ? ` · ${c.origin}` : ''}`}
                      className="group relative rounded-xl overflow-hidden bg-store-surface border border-[#D9CBB5] shadow-sm hover:border-emerald-400 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300"
                    >
                      <div className="relative aspect-square">
                        {c.image ? (
                          <Image src={c.image} alt={c.name} fill className="object-cover transition-transform duration-500 group-hover:scale-110" sizes="80px" />
                        ) : (
                          <div className="w-full h-full grid place-items-center bg-[#EFE8DA] text-emerald-800"><Box className="w-5 h-5" /></div>
                        )}
                        <span className="absolute top-1 left-1 bg-slate-950/80 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full">×{c.qty}</span>
                        {c.highlight && (
                          <span className="absolute top-1 right-1 bg-amber-400 text-amber-950 rounded-full p-0.5 shadow-md" title="Ulduz məhsul">
                            <Star className="w-2.5 h-2.5 fill-current" />
                          </span>
                        )}
                      </div>
                      <div className="px-1 py-1">
                        <p className="text-[8px] font-black text-slate-900 leading-tight line-clamp-2 min-h-[16px]">{c.name}</p>
                        <p className="text-[8px] font-bold text-emerald-800 mt-0.5">{c.lineTotal === null ? '' : `${c.lineTotal.toFixed(2)} ₼`}</p>
                      </div>
                    </motion.div>
                  ))}
                  {compRows.length > 4 && (
                    <motion.button
                      type="button"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.3 }}
                      onClick={() => setShowContents(true)}
                      className="rounded-xl bg-emerald-900/90 text-white flex flex-col items-center justify-center aspect-square border border-emerald-700 hover:bg-emerald-800 transition cursor-pointer"
                      aria-label="Tam tərkibi gör"
                    >
                      <span className="text-sm font-black">+{compRows.length - 4}</span>
                      <span className="text-[8px] font-bold uppercase">bax</span>
                    </motion.button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowContents(true)}
                  className="w-full inline-flex items-center justify-center gap-1.5 pt-1 text-[10px] font-black uppercase tracking-wider text-emerald-800 hover:text-emerald-950 underline underline-offset-4 transition"
                >
                  <Eye className="w-3.5 h-3.5" /> Tam tərkibi şəkillərlə bax
                </button>
              </div>
            );
          })()}

          {/* TƏRKİB MODALI */}
          <BasketContentsModal
            basket={showContents ? item : null}
            products={allProducts}
            onClose={() => setShowContents(false)}
            onCustomize={onCustomize}
            customizing={customizing}
            initialVariantId={variantData?.id}
          />

          {/* PRICE + QTY */}
          <div className="pt-3 border-t-2 border-slate-100 flex items-center justify-between gap-3">
            <div>
              <div className="flex items-baseline gap-2">
                <motion.span
                  key={totalPrice}
                  initial={{ scale: 1.1 }}
                  animate={{ scale: 1 }}
                  className="text-3xl font-black text-slate-950 tracking-tight"
                >
                  {totalPrice.toFixed(2)}
                </motion.span>
                <span className="text-xs font-black text-emerald-800">AZN</span>
                {originalPrice && (
                  <span className="text-xs text-slate-400 line-through font-bold">
                    {(originalPrice * qty).toFixed(2)}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-500 font-bold block mt-0.5">
                {qty} {item.unit || 'səbət'} üçün
              </span>
            </div>
            <div className="flex items-center bg-slate-100 rounded-2xl p-1 border-2 border-slate-200 shadow-inner">
              <motion.button
                whileTap={{ scale: 0.85 }}
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="w-8 h-8 rounded-xl bg-store-surface flex items-center justify-center font-black text-sm text-slate-800 shadow-sm"
              >
                −
              </motion.button>
              <span className="w-8 text-center text-sm font-black text-slate-950 select-none">{qty}</span>
              <motion.button
                whileTap={{ scale: 0.85 }}
                type="button"
                onClick={() => setQty((q) => Math.min(stockLevel, 100, q + 1))}
                className="w-8 h-8 rounded-xl bg-emerald-700 text-white flex items-center justify-center font-black text-sm shadow-sm hover:bg-emerald-800"
              >
                +
              </motion.button>
            </div>
          </div>

          {/* ACTIONS */}
          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              disabled={customizing || !variantData}
              aria-busy={customizing}
              onClick={() => void onCustomize(item, variantData?.id)}
              className="py-3.5 px-3 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-950 border-2 border-amber-300 text-xs font-black transition flex items-center justify-center gap-2 shadow-sm"
            >
              <SlidersHorizontal className="w-4 h-4 text-amber-700" aria-hidden="true" />
              {customizing ? 'Stok yoxlanılır…' : 'Fərdiləşdir'}
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={handleAddAction}
              disabled={isOutOfStock}
              className={`py-3.5 px-3 rounded-2xl text-xs font-black transition flex items-center justify-center gap-2 shadow-lg disabled:opacity-40 ${
                added
                  ? 'bg-slate-950 text-white'
                  : 'storefront-buy-button'
              }`}
            >
              {added ? (
                <>
                  <Check className="w-4 h-4 stroke-[3]" /> Əlavə!
                </>
              ) : (
                <>
                  <ShoppingCart className="w-4 h-4" /> Səbətə At
                </>
              )}
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// 💬 TESTIMONIALS
// ═══════════════════════════════════════════════════════════════════
const TestimonialsSection = BasketTestimonials;

// ═══════════════════════════════════════════════════════════════════
// ❓ FAQ
// ═══════════════════════════════════════════════════════════════════
const FAQSection = () => {
  const faqs = [
    { q: 'Səbətlərə hansı məhsullar daxildir?', a: 'Hər səbətdə bal, pendir, kərə yağı, quru meyvələr, süd məhsulları kimi ənənəvi Gədəbəy nemətləri var. Fərdi səbətlərdə tərkibi tam özünüz seçirsiniz.' },
    { q: 'Fərdi səbət necə hazırlanır?', a: 'Konstruktorda kataloqdan məhsulları seçib səbətə atın, ölçü və hədiyyə əlavələrini təyin edin. Sistem avtomatik qiyməti hesablayır.' },
    { q: 'Çatdırılma müddəti nə qədərdir?', a: 'Bakı daxili 24 saat, bölgələrə 2-3 iş günü ərzində soyuduculu nəqliyyatla çatdırılır. 50 ₼-dən yuxarı sifarişlərə standart çatdırılma pulsuzdur.' },
    { q: 'Ödəniş variantları hansılardır?', a: 'Qapıda nağd, kartla və ya bank köçürməsi ilə ödəniş mümkündür.' },
  ];
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 mt-16">
      <div className="text-center mb-8">
        <span className="inline-flex items-center gap-2 bg-amber-100 text-amber-900 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider mb-3">
          <HelpCircle className="w-3.5 h-3.5" /> Suallar
        </span>
        <h2 className="text-2xl sm:text-4xl font-black text-slate-950">
          Tez-tez Verilən Suallar
        </h2>
      </div>
      <div className="space-y-3">
        {faqs.map((f, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="rounded-2xl border-2 border-[#D4C3A3] bg-store-surface overflow-hidden"
          >
            <button
              onClick={() => setOpenIdx(openIdx === i ? null : i)}
              className="w-full flex items-center justify-between gap-3 p-4 text-left hover:bg-[#FAF7F2] transition"
            >
              <span className="text-sm font-black text-slate-900">{f.q}</span>
              {openIdx === i ? (
                <ChevronUp className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>
            <AnimatePresence>
              {openIdx === i && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <p className="px-4 pb-4 text-xs text-slate-600 leading-relaxed font-medium">
                    {f.a}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </div>
    </section>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 MAIN PAGE
// ═══════════════════════════════════════════════════════════════════
export default function UltimateBasketsPage() {
  const router = useRouter();
  const allProducts = useApp((s) => s.products);
  const cartTotal = useApp((s) => s.cartTotal);
  const catalog = useBaskets();
  const { data: baskets, isLoading } = catalog;
  const addItem = useBasketStore(state => state.addItem);
  const { isWishlisted, toggle: toggleWishlist } = useWishlistStorage();

  const [activeTab, setActiveTab] = useState<'all' | 'catalog' | 'custom'>('all');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [selectedBudget, setSelectedBudget] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc' | 'newest'>('popular');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [compareList, setCompareList] = useState<string[]>([]);
  const [flyingParticles, setFlyingParticles] = useState<
    Array<{ id: number; startX: number; startY: number }>
  >([]);

  const { scrollYProgress } = useScroll();
  const heroY = useTransform(scrollYProgress, [0, 0.3], [0, -60]);
  const freeShipThreshold = useApp((s) => s.storefrontConfig.freeShippingThreshold);

  const { customize: handleCustomizeBasket, pendingBasketId } = useCustomizeCatalogBasket();

  const handleAddToBasket = useCallback(
    (basketItem: BasketAddItem, cardElement: HTMLElement | null) => {
      if (cardElement) {
        const rect = cardElement.getBoundingClientRect();
        const particleId = Date.now();
        setFlyingParticles((prev) => [
          ...prev,
          {
            id: particleId,
            startX: rect.left + rect.width / 2,
            startY: rect.top + rect.height / 3,
          },
        ]);
        setTimeout(() => {
          setFlyingParticles((prev) => prev.filter((p) => p.id !== particleId));
        }, 650);
      }

      // 🔥 TAM SƏBƏT BİR ELEMENT KİMİ
      addItem({
        basketId: basketItem.basketId,
        variantId: basketItem.variantId || 'default',
        basketName: basketItem.basketName,
        variantName: basketItem.variantName,
        description: basketItem.description || '',
        origin: basketItem.origin || 'Gədəbəy',
        price: basketItem.price,
        originalPrice: basketItem.originalPrice,
        discountPercent: basketItem.discountPercent,
        quantity: basketItem.quantity || 1,
        image: basketItem.image,
        stock: basketItem.stock ?? 0,
        contents: basketItem.contents || [],
        extras: basketItem.extras || [],
        customConfig: basketItem.customConfig,
      });

      toast.success(`${basketItem.basketName} səbətə qoyuldu! 🧺🌾`);
    },
    [addItem]
  );

  const handleCompareToggle = useCallback((id: string) => {
    setCompareList((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) {
        toast.error('Maksimum 3 səbət müqayisə edilə bilər');
        return prev;
      }
      return [...prev, id];
    });
  }, []);

  const filteredBaskets = useMemo(() => {
    if (!baskets) return [];
    let list = [...baskets].filter((b) => !b.archived);
    if (activeTab === 'catalog') list = list.filter((b) => b.source === 'catalog' || !b.source);
    else if (activeTab === 'custom')
      list = list.filter((b) => b.source === 'custom' && b.status === 'approved');
    if (selectedRegion !== 'all') list = list.filter((b) => b.type === selectedRegion);
    if (selectedBudget !== 'all') {
      const ranges: Record<string, [number, number]> = {
        under30: [0, 30],
        '30-60': [30, 60],
        '60-100': [60, 100],
        over100: [100, Infinity],
      };
      const [min, max] = ranges[selectedBudget] || [0, Infinity];
      list = list.filter((b) => {
        const p = Number(b.variants?.[0]?.price || 0);
        return p >= min && p < max;
      });
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(
        (b) =>
          b.name?.toLowerCase().includes(q) ||
          b.description?.toLowerCase().includes(q) ||
          b.origin?.toLowerCase().includes(q)
      );
    }
    if (sortBy === 'price_asc')
      list.sort(
        (a, b) => Number(a.variants?.[0]?.price || 0) - Number(b.variants?.[0]?.price || 0)
      );
    else if (sortBy === 'price_desc')
      list.sort(
        (a, b) => Number(b.variants?.[0]?.price || 0) - Number(a.variants?.[0]?.price || 0)
      );
    else if (sortBy === 'newest')
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return list;
  }, [baskets, activeTab, selectedRegion, selectedBudget, searchTerm, sortBy]);

  const currentCartTotal = cartTotal ? cartTotal() : 0;

  // Son baxılan səbətlər — axtarış/filtr aktivdirsə gizlət
  const recentIds = useRecentBaskets();
  const recentBaskets = useMemo(() => {
    if (!baskets || recentIds.length === 0) return [];
    return recentIds
      .map((id) => baskets.find((b) => b.id === id))
      .filter((b): b is Basket => Boolean(b) && !b!.archived)
      .slice(0, 8);
  }, [baskets, recentIds]);
  const showRecentRail =
    recentBaskets.length > 0 &&
    !searchTerm.trim() &&
    selectedRegion === 'all' &&
    selectedBudget === 'all' &&
    activeTab === 'all';

  if (catalog.isError && !baskets) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center" role="alert">
        <h1 className="text-2xl font-semibold">Səbət kataloqu yüklənmədi</h1>
        <p className="my-4 text-ui-muted">{catalog.error instanceof Error ? catalog.error.message : 'Səbətlər yüklənmədi.'}</p>
        <button type="button" className="storefront-buy-button min-h-11 px-5"
          disabled={catalog.isFetching} onClick={() => void catalog.refetch()}>
          {catalog.isFetching ? 'Yüklənir…' : 'Yenidən yoxla'}
        </button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-store-canvas pb-40">
        {/* Hero skeleton */}
        <div className="pt-20 pb-24 sm:pt-28 sm:pb-32 px-4 sm:px-6 text-center space-y-5">
          <div className="mx-auto h-8 w-64 rounded-full bg-[#E8DFC8] animate-pulse" />
          <div className="mx-auto h-14 sm:h-20 w-[90%] max-w-3xl rounded-3xl bg-[#E3D7C3] animate-pulse" />
          <div className="mx-auto h-5 w-[70%] max-w-xl rounded-full bg-[#EFE8DA] animate-pulse" />
        </div>
        {/* Card skeletons */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 -mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="rounded-[2rem] border-2 border-[#D4C3A3] bg-store-surface overflow-hidden shadow-sm animate-pulse"
              style={{ animationDelay: `${i * 120}ms` }}
            >
              <div className="aspect-[4/3] bg-gradient-to-br from-[#EFE8DA] to-[#E3D7C3]" />
              <div className="p-5 space-y-3">
                <div className="h-5 w-3/4 rounded-full bg-[#EFE8DA]" />
                <div className="h-4 w-1/2 rounded-full bg-[#EFE8DA]" />
                <div className="h-10 w-full rounded-2xl bg-[#EFE8DA]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-[#FAF7F2] text-slate-900 pb-40 relative overflow-x-hidden selection:bg-emerald-800 selection:text-white"
      style={{ backgroundImage: `url("${JUTE_FABRIC_SVG}")` }}
    >
      <LiveBasketPurchasePopup baskets={baskets || []} />

      {flyingParticles.map((particle) => (
        <motion.div
          key={particle.id}
          initial={{
            position: 'fixed',
            left: particle.startX,
            top: particle.startY,
            scale: 1.4,
            opacity: 1,
            zIndex: 9999,
          }}
          animate={{
            left: typeof window !== 'undefined' ? window.innerWidth - 85 : 500,
            top: typeof window !== 'undefined' ? window.innerHeight - 85 : 600,
            scale: 0.3,
            opacity: 0.7,
            rotate: 360,
          }}
          transition={{ duration: 0.65, ease: [0.2, 0.8, 0.2, 1] }}
          className="pointer-events-none flex items-center justify-center p-3.5 bg-gradient-to-br from-amber-400 via-orange-500 to-emerald-700 rounded-full shadow-2xl text-white font-black border-2 border-white"
        >
          🧺
        </motion.div>
      ))}

      <div className="hidden lg:block">
        <FloatingVillageElement icon={Mountain} delay={0} x="4%" y="18%" />
        <FloatingVillageElement icon={Trees} delay={2} x="92%" y="24%" />
        <FloatingVillageElement icon={Leaf} delay={1} x="86%" y="68%" />
        <FloatingVillageElement icon={Droplets} delay={3} x="6%" y="74%" />
      </div>

      {/* HERO */}
      <motion.section
        style={{ y: heroY }}
        className="relative pt-20 pb-24 sm:pt-28 sm:pb-32 px-4 sm:px-6 text-center overflow-hidden bg-gradient-to-b from-[#EFE8DA] via-[#FAF7F2] to-[#FAF7F2] border-b-2 border-[#D4C3A3]"
      >
        {/* Ambient parlaq kürələr */}
        <motion.div
          aria-hidden
          className="absolute -top-32 -left-32 w-[34rem] h-[34rem] rounded-full bg-emerald-700/10 blur-3xl pointer-events-none"
          animate={{ x: [0, 40, 0], y: [0, 30, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          aria-hidden
          className="absolute -bottom-40 -right-24 w-[30rem] h-[30rem] rounded-full bg-amber-500/10 blur-3xl pointer-events-none"
          animate={{ x: [0, -50, 0], y: [0, -25, 0] }}
          transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        />
        <div className="max-w-6xl mx-auto space-y-6 relative z-10 lg:grid lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-12 lg:space-y-0 lg:text-left">
          <div className="space-y-6">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="inline-flex items-center gap-2.5 bg-[#E3D7C3] text-store-ink px-6 py-2.5 rounded-full text-xs font-black uppercase tracking-wider border-2 border-[#CFC0A6] shadow-sm"
          >
            <Sparkles
              className="w-4 h-4 text-emerald-800 animate-spin"
              style={{ animationDuration: '6s' }}
            />
            Hazır və fərdi hədiyyə səbətləri
          </motion.div>
          <motion.h1
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.1 }}
            className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight leading-[1.02] text-slate-950"
          >
            Hədiyyə səbətləri <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-950 via-emerald-800 to-amber-800">
              Yaylaq dadları ilə
            </span>
          </motion.h1>
          <motion.p
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="text-base sm:text-xl text-slate-700 max-w-2xl leading-relaxed font-semibold px-4 lg:px-0"
          >
            Dağ balı, kərə yağı, motal pendiri və quru meyvələrlə zənginləşdirilmiş hazır kənd
            paketləri. Fərdiləşdirin və ya öz səbətinizi sıfırdan qurun.
          </motion.p>
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-4"
          >
            <LiveBasketViewerTicker />
            <Link
              href="/baskets/build"
              className="px-8 py-4 rounded-full bg-emerald-900 hover:bg-store-dark text-white font-black text-xs sm:text-sm uppercase tracking-wider shadow-2xl shadow-emerald-900/30 hover:scale-105 active:scale-95 transition flex items-center gap-3"
            >
              <SlidersHorizontal className="w-4 h-4 text-amber-300" /> Öz səbətimi hazırlayım →
            </Link>
            <Link href="#basket-ideas" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ui-ink underline underline-offset-4">
              Səbət ideyalarına bax <ChevronDown size={17} aria-hidden="true" />
            </Link>
          </motion.div>
          </div>

          <BasketCollectionPhoto />
        </div>
      </motion.section>

      {/* FREE DELIVERY */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 -mt-8 relative z-20">
        <BasketFreeDeliveryProgress cartSubtotal={currentCartTotal} threshold={freeShipThreshold && freeShipThreshold > 0 ? freeShipThreshold : 30} />
      </section>

      <TrustStrip />
      <TrendingBadgesStrip baskets={baskets || []} />
      <HowItWorksSection />

      {/* SON BAXILANLAR */}
      {showRecentRail && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-12">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">
              Son baxdıklarınız
            </h3>
          </div>
          <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2 -mx-1 px-1">
            {recentBaskets.map((b, i) => {
              const offer = basketOffer(b);
              return (
                <motion.div
                  key={b.id}
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="shrink-0"
                >
                  <Link
                    href={`/baskets/${b.slug || b.id}`}
                    className="group flex items-center gap-3 w-64 rounded-2xl border-2 border-[#D4C3A3] bg-store-surface p-2.5 shadow-sm hover:shadow-lg hover:border-emerald-700/40 transition-all"
                  >
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#EFE8DA] shrink-0">
                      <Image
                        src={resolveImageUrl(b.media?.[0], '/placeholder.png')}
                        alt={b.name}
                        width={64}
                        height={64}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black text-slate-900 truncate group-hover:text-emerald-800 transition-colors">
                        {b.name}
                      </p>
                      <p className="text-[11px] font-bold text-emerald-700 mt-0.5">
                        {formatCurrency(offer.price)}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-700 group-hover:translate-x-1 transition-all shrink-0" />
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* FILTERS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-10 space-y-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 border-b-2 border-[#D4C3A3] pb-5">
          <div className="flex items-center gap-2 p-2 bg-[#EFE8DA] rounded-3xl border-2 border-[#D4C3A3] shadow-inner overflow-x-auto no-scrollbar">
            {([
              { key: 'all', label: 'Hamısı' },
              { key: 'catalog', label: 'Kataloq' },
              { key: 'custom', label: 'Müştəri Səbətləri' },
            ] as const).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-5 py-3 rounded-2xl text-xs font-black transition-all whitespace-nowrap ${
                  activeTab === tab.key
                    ? 'bg-emerald-900 text-white shadow-lg'
                    : 'text-slate-700 hover:text-slate-950 bg-white/50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Səbət axtar..."
                className="w-full pl-10 pr-4 py-2.5 bg-store-surface border-2 border-[#D4C3A3] rounded-2xl text-xs font-bold outline-none focus:border-store-on-dark/25 shadow-sm"
              />
            </div>
            <select
              value={sortBy}
              onChange={event => {
                const value = event.currentTarget.value;
                if (value === 'popular' || value === 'price_asc' || value === 'price_desc' || value === 'newest') {
                  setSortBy(value);
                }
              }}
              className="px-3 py-2.5 bg-store-surface border-2 border-[#D4C3A3] rounded-2xl text-xs font-black text-slate-800 outline-none cursor-pointer"
            >
              <option value="popular">Populyar</option>
              <option value="price_asc">Qiymət ↑</option>
              <option value="price_desc">Qiymət ↓</option>
              <option value="newest">Ən yeni</option>
            </select>
            <div className="flex bg-store-surface border-2 border-[#D4C3A3] rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-2.5 transition ${
                  viewMode === 'grid'
                    ? 'bg-emerald-900 text-white'
                    : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Grid3x3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-2.5 transition ${
                  viewMode === 'list'
                    ? 'bg-emerald-900 text-white'
                    : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 mb-2">
            <Wallet className="w-3.5 h-3.5 text-emerald-700" />
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
              Büdcə aralığı
            </span>
          </div>
          <BudgetFilter selected={selectedBudget} onSelect={setSelectedBudget} />
        </div>

        <div>
          <div className="flex items-center gap-2 mb-2">
            <MapPin className="w-3.5 h-3.5 text-emerald-700" />
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
              Məhsul bölgüsü
            </span>
          </div>
          <div
            role="group"
            aria-label="Məhsul bölgüsü"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar rounded-2xl border-2 border-[#D4C3A3] bg-[#EFE8DA] p-1.5 shadow-inner w-fit max-w-full"
          >
            {[
              { key: 'all', label: 'Bütün Bölgələr', icon: Sparkles },
              { key: 'gence', label: 'Gəncə', icon: Sun },
              { key: 'gedebey', label: 'Gədəbəy', icon: Mountain },
              { key: 'sheki', label: 'Şəki', icon: Crown },
              { key: 'ramazan', label: 'Ramazan', icon: Moon },
            ].map((t) => {
              const isActive = selectedRegion === t.key;
              const Icon = t.icon;
              return (
                <motion.button
                  key={t.key}
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setSelectedRegion(t.key)}
                  aria-pressed={isActive}
                  className={`relative shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-black transition-colors duration-200 ${
                    isActive
                      ? 'bg-amber-400 text-slate-950 shadow-md'
                      : 'text-slate-600 hover:text-slate-950 hover:bg-white/70'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="region-active"
                      className="absolute inset-0 rounded-xl bg-amber-400"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    />
                  )}
                  <Icon className="relative w-3.5 h-3.5" />
                  <span className="relative">{t.label}</span>
                </motion.button>
              );
            })}
          </div>
        </div>
      </section>

      {/* BASKET GRID */}
      <section id="hazir-sebetler" aria-label="Hazır səbətlər" className="max-w-7xl mx-auto px-4 sm:px-6 mt-8 scroll-mt-28">
        {/* Nəticə sayı — animasiyalı */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <motion.div
            key={filteredBaskets.length}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center gap-2.5 bg-store-surface border-2 border-[#D4C3A3] rounded-full px-5 py-2.5 shadow-sm"
          >
            <Package className="w-4 h-4 text-emerald-700" />
            <span className="text-xs font-black text-slate-800 uppercase tracking-wider">
              {filteredBaskets.length} səbət tapıldı
            </span>
            {(searchTerm || selectedRegion !== 'all' || selectedBudget !== 'all' || activeTab !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedRegion('all');
                  setSelectedBudget('all');
                  setActiveTab('all');
                }}
                className="ml-1 text-[10px] font-black text-rose-600 hover:text-rose-700 uppercase tracking-wider underline underline-offset-2"
              >
                Filtrləri təmizlə
              </button>
            )}
          </motion.div>
        </div>
        {filteredBaskets.length === 0 ? (
          <div className="p-20 rounded-[3rem] border-2 border-dashed border-[#D4C3A3] bg-store-surface text-center space-y-4 shadow-xl">
            <Package className="w-16 h-16 text-slate-300 mx-auto animate-bounce" />
            <h3 className="text-2xl font-black text-slate-900">Səbət tapılmadı</h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto font-medium">
              Fərdi konstruktordan istifadə edərək öz səbətinizi yaradın.
            </p>
            <Link
              href="/baskets/build"
              className="inline-flex items-center gap-2.5 px-8 py-4 rounded-full bg-store-dark text-white font-black text-xs uppercase tracking-wider shadow-lg hover:bg-emerald-900 transition"
            >
              Fərdi Konstruktoru Aç →
            </Link>
          </div>
        ) : (
          <div
            className={
              viewMode === 'grid'
                ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8'
                : 'space-y-4'
            }
          >
            {filteredBaskets.map((basket) => (
              <BasketCardRustic3D
                key={basket.id}
                item={basket}
                onAdd={handleAddToBasket}
                onCustomize={handleCustomizeBasket}
                customizing={pendingBasketId === basket.id}
                isWishlisted={isWishlisted(basket.id)}
                onWishlist={() => toggleWishlist(basket.id)}
                isComparing={compareList.includes(basket.id)}
                onCompare={() => handleCompareToggle(basket.id)}
              />
            ))}
          </div>
        )}
      </section>

      <BasketIdeasCatalog />
      <TestimonialsSection />
      <FAQSection />

      {/* BIG CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-20">
        <div
          className="relative overflow-hidden rounded-[3rem] bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-950 p-8 sm:p-16 text-white shadow-2xl border-4 border-[#7A5932]"
          style={{ backgroundImage: `url("${WICKER_PATTERN_SVG}")` }}
        >
          <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-10">
            <div className="space-y-4 max-w-2xl text-center lg:text-left">
              <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-md">
                <Sparkles className="w-4 h-4 fill-slate-950" /> Öz Səbətini Yığ
              </span>
              <h2 className="text-3xl sm:text-6xl font-black leading-tight tracking-tight">
                Standart Səbətlər <br />
                <span className="text-amber-300">Sizi Qane Etmir?</span>
              </h2>
              <p className="text-store-on-dark text-sm sm:text-base leading-relaxed font-medium">
                Yüzlərlə dağ balı, kənd pendiri, nehrə yağı, quru meyvə və şəfalı bitkiləri seçərək
                öz fərdi səbətinizi formalaşdırın.
              </p>
            </div>
            <Link
              href="/baskets/build"
              className="px-9 py-5 rounded-[2rem] bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 hover:from-amber-500 hover:to-orange-600 text-slate-950 font-black text-sm uppercase tracking-wider shadow-[0_20px_50px_rgba(245,158,11,0.35)] hover:scale-105 active:scale-95 transition flex items-center gap-3 shrink-0"
            >
              Fərdi Konstruktora Keç <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
        </div>
      </section>

      <BasketCompareModal
        baskets={baskets || []}
        products={allProducts}
        selectedIds={compareList}
        onClose={() => setCompareList([])}
        onToggle={handleCompareToggle}
      />
    </div>
  );
}
