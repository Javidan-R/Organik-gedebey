// src/app/(storefront)/baskets/build/page.tsx
'use client';

import { replaceBrowserSearch, useBrowserSearch, useStoredText } from '@/hooks/useBrowserValue';
import { BasketIdeasCatalog } from '@/components/ui/organisms/BasketIdeasCatalog';
import { farmBasketImages } from '@/data/basket-campaign';
import { useProgressiveStorefrontCatalog } from '@/hooks/useStorefrontCatalog';
import type { CatalogPagination } from '@/lib/data/catalog-client';
import type { Product } from '@/types/products';
import type { Category } from '@/lib/types';
import { RegionCollection } from '@/components/ui/organisms/RegionCollection';
import { matchesRegion, regionById } from '@/lib/commerce/regions';
import React, {
  memo,
  useState,
  useMemo,
  useEffect,
  useCallback,
  useDeferredValue,
  useRef,
} from 'react';
import { motion, AnimatePresence } from '@/lib/motion';
import {
  ShoppingCart, Leaf, Sparkles, Check, Truck, Search,
  Package, ArrowRight, Flame, Inbox, Plus, Minus, Trash2, RotateCcw, Save,
  Loader2, Grid3x3, List, ChevronDown, ChevronUp, X,
  Zap, Box, Boxes, Users, Award, Wand2, Gift, Mountain, Trees, Droplets,
  ArrowLeft, Lightbulb, Package2, CheckCircle2, Rocket,
} from 'lucide-react';
import {
  customExtrasPrice, CUSTOM_SIZES, GIFT_PRICES, SPEED_PRICES,
  configuredFreeDeliveryThreshold, deliveryProgress, MAX_LINE_QUANTITY,
  moneyCents,
} from '@/lib/commerce/rules';
import { productOffer, remainingPackQuantity } from '@/lib/commerce/product-offer';
import { avgRating } from '@/lib/calc';
import { suggestBasketProducts } from '@/lib/commerce/basket-suggestions';
import {
  BUILDER_TEMPLATE_KEY, parseBuilderTemplate, saveBuilderTemplate, clearBuilderTemplate,
  type BuilderTemplate, type BuilderTemplateItem,
} from '@/lib/commerce/builder-template';
import { useConfetti, type ConfettiPiece } from '@/hooks/useConfetti';
import { useBasketStore } from '@/stores/basketStore';
import { useApp } from '@/lib/store';
import { estimateDelivery } from '@/lib/commerce/delivery';
import Image from '@/components/StorefrontImage';
import { CardProductImage } from '@/components/ui/molecules/CardProductImage';
import { categoryPhoto } from '@/lib/storefront/category-photo';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { formatCurrency, resolveImageUrl } from '@/utils/product';

/** "Səbətdən fərdiləşdir" axınından gələn baza layihə (basketStore.builderDraft) */
type BasketStoreDraft = {
  baseBasketId: string;
  basketName: string;
  items: BuilderTemplateItem[];
} | null;

// ═══════════════════════════════════════════════════════════════════
// 🎨 PATTERNS
// ═══════════════════════════════════════════════════════════════════
const WICKER_PATTERN_SVG = `data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 0h20v20H0V0zm20 20h20v20H20V20z' fill='%23d8cbb7' fill-opacity='0.25'/%3E%3Cpath d='M20 0h20v20H20V0zM0 20h20v20H0V20z' fill='%23c7b79e' fill-opacity='0.15'/%3E%3Cpath d='M0 10h40v2H0v-2zm0 20h40v2H0v-2zM10 0h2v40h-2V0zm20 0h2v40h-2V0z' fill='%23a89373' fill-opacity='0.1'/%3E%3C/svg%3E`;
const JUTE_FABRIC_SVG = `data:image/svg+xml,%3Csvg width='24' height='24' viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 0h12v12H0V0zm12 12h12v12H12V12z' fill='%239e8766' fill-opacity='0.08'/%3E%3Cpath d='M12 0h12v12H12V0zM0 12h12v12H0V12z' fill='%237a6444' fill-opacity='0.05'/%3E%3C/svg%3E`;

// ═══════════════════════════════════════════════════════════════════
// 🎨 CONSTANTS
// ═══════════════════════════════════════════════════════════════════
const BASKET_SIZE_OPTIONS = [
  {
    key: 'small',
    label: 'Kiçik Səbət',
    desc: '1-2 nəfərlik',
    persons: 2,
    minPrice: 25,
    maxProducts: CUSTOM_SIZES.small.maxProducts,
    icon: Box,
    color: 'from-emerald-500 to-teal-600',
    basePrice: CUSTOM_SIZES.small.basePrice,
  },
  {
    key: 'medium',
    label: 'Orta Səbət',
    desc: '3-4 nəfərlik',
    persons: 4,
    minPrice: 45,
    maxProducts: CUSTOM_SIZES.medium.maxProducts,
    icon: Boxes,
    color: 'from-amber-500 to-orange-600',
    basePrice: CUSTOM_SIZES.medium.basePrice,
  },
  {
    key: 'large',
    label: 'Böyük Səbət',
    desc: '5-7 nəfərlik',
    persons: 6,
    minPrice: 75,
    maxProducts: CUSTOM_SIZES.large.maxProducts,
    icon: Package2,
    color: 'from-rose-500 to-pink-600',
    basePrice: CUSTOM_SIZES.large.basePrice,
  },
  {
    key: 'family',
    label: 'Ailəvi Ziyafət',
    desc: '8+ nəfərlik',
    persons: 9,
    minPrice: 120,
    maxProducts: CUSTOM_SIZES.family.maxProducts,
    icon: Users,
    color: 'from-purple-500 to-indigo-600',
    basePrice: CUSTOM_SIZES.family.basePrice,
  },
] as const;

const BASKET_THEMES = [
  { key: 'classic', label: 'Klassik Həsir', icon: '🧺', desc: 'Təbii həsir toxuması' },
  { key: 'rustic', label: 'Kənd Rustik', icon: '🌾', desc: 'Kətan örtüklü' },
  { key: 'premium', label: 'Premium Qutu', icon: '🎁', desc: 'Məxmər astarlı' },
  { key: 'eco', label: 'Eko Kağız', icon: '🌿', desc: 'Geri dönüşümlü' },
] as const;

const GIFT_OPTIONS = [
  { key: 'card', label: 'Hədiyyə Kartı', price: GIFT_PRICES['card'], icon: '💌' },
  { key: 'ribbon', label: 'Atlas Lent', price: GIFT_PRICES['ribbon'], icon: '🎀' },
  { key: 'honey-dipper', label: 'Bal Qaşığı', price: GIFT_PRICES['honey-dipper'], icon: '🍯' },
  { key: 'tea-set', label: 'Çay Dəsti', price: GIFT_PRICES['tea-set'], icon: '☕' },
  { key: 'knife', label: 'Pendir Bıçağı', price: GIFT_PRICES['knife'], icon: '🔪' },
  { key: 'napkin', label: 'Əl Toxuması Salfet', price: GIFT_PRICES['napkin'], icon: '🧵' },
] as const;

const DELIVERY_SPEED_OPTIONS = [
  { key: 'standard', label: 'Standart', desc: '2-3 iş günü', price: SPEED_PRICES.standard, icon: Truck },
  { key: 'express', label: 'Ekspres', desc: '24 saat ərzində', price: SPEED_PRICES.express, icon: Zap },
  { key: 'sameday', label: 'Həmin Gün', desc: 'Bakı daxili', price: SPEED_PRICES.sameday, icon: Rocket },
] as const;

// ═══════════════════════════════════════════════════════════════════
// 🎉 CONFETTI CANVAS (hook: @/hooks/useConfetti)
// ═══════════════════════════════════════════════════════════════════
const ConfettiCanvas = ({ pieces }: { pieces: ConfettiPiece[] }) => (
  <div className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden">
    <AnimatePresence>
      {pieces.map((p) => (
        <motion.div
          key={p.id}
          initial={{ y: -50, x: `${p.x}vw`, opacity: 1, rotate: 0, scale: 1 }}
          animate={{ y: '100vh', opacity: [1, 1, 0], rotate: 720, scale: [1, 1.2, 0.5] }}
          exit={{ opacity: 0 }}
          transition={{ duration: 3, ease: 'easeIn' }}
          className="absolute text-3xl"
        >
          {p.emoji}
        </motion.div>
      ))}
    </AnimatePresence>
  </div>
);

// ═══════════════════════════════════════════════════════════════════
// 🌾 FLOATING ELEMENTS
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
// 🎯 HERO SECTION
// ═══════════════════════════════════════════════════════════════════
const BuilderHero = ({
  itemCount,
  totalPrice,
  maxProducts,
}: {
  itemCount: number;
  totalPrice: number;
  maxProducts: number;
}) => {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-10">
      <div className="grid overflow-hidden rounded-[2rem] bg-[#183629] text-[#fff6e4] md:grid-cols-[1fr_1.1fr]">
        <div className="flex flex-col items-start justify-center gap-5 px-6 py-9 sm:px-12 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#edd098]">Yaylaq sovqatı</p>
          <h1 className="max-w-[15ch] font-serif text-4xl leading-[1.05] sm:text-6xl">
            Süfrəni seç. Sovqatı hazırla.
          </h1>
          <p className="max-w-sm text-sm leading-relaxed text-[#e6ddc8] sm:text-base">
            Ailə süfrəsi və ya hədiyyə üçün sevdiyiniz kənd məhsullarını bir səbətdə toplayın.
            Büdcəni siz seçin, uyğun məhsulları biz təklif edək.
          </p>
          <a href="#basket-products" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#f2d59c] px-5 font-bold text-[#183629] motion-safe:transition-colors hover:bg-[#ffe7b9] focus-visible:outline-2 focus-visible:outline-offset-4">
            Məhsul seç <ArrowRight className="size-4" aria-hidden />
          </a>
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-white/20 pt-4 text-sm tabular-nums">
            <span>{itemCount} / {maxProducts} məhsul</span>
            <strong>{formatCurrency(totalPrice)}</strong>
          </div>
        </div>
        <figure className="relative m-0 aspect-[16/9] md:aspect-auto">
          <Image src={farmBasketImages.villageFeast} alt="Kənd çolpası, pendir, yumurta, bal və mürəbbə ilə dolu iri həsir səbət" fill sizes="(max-width: 767px) 100vw, 50vw" className="object-contain" fetchPriority="high" loading="eager" />
          <figcaption className="absolute inset-x-0 bottom-0 bg-store-dark/85 px-3 py-2 text-xs text-store-on-dark">Tərtibat nümunəsi</figcaption>
        </figure>
      </div>
    </section>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 📊 PROGRESS STEPS
// ═══════════════════════════════════════════════════════════════════
const ProgressSteps = ({
  currentStep,
  steps,
}: {
  currentStep: number;
  steps: Array<{
    key: number;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}) => (
  <div className="max-w-5xl mx-auto px-4 py-6">
    <div className="flex items-center justify-between gap-2">
      {steps.map((step, idx) => {
        const isActive = currentStep === step.key;
        const isCompleted = currentStep > step.key;
        const Icon = step.icon;
        return (
          <React.Fragment key={step.key}>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.1 }}
              className="flex flex-col items-center gap-2 flex-1"
            >
              <motion.div
                animate={{
                  scale: isActive ? 1.15 : 1,
                  boxShadow: isActive
                    ? '0 0 20px rgba(16,185,129,0.5)'
                    : '0 0 0 rgba(0,0,0,0)',
                }}
                className={`w-10 h-10 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center border-2 transition-all ${
                  isCompleted
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : isActive
                    ? 'bg-emerald-900 border-emerald-900 text-white'
                    : 'bg-store-surface border-slate-300 text-slate-400'
                }`}
              >
                {isCompleted ? <Check className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
              </motion.div>
              <span
                className={`text-[10px] sm:text-xs font-black uppercase tracking-wider text-center ${
                  isActive
                    ? 'text-emerald-900'
                    : isCompleted
                    ? 'text-emerald-700'
                    : 'text-slate-400'
                }`}
              >
                {step.label}
              </span>
            </motion.div>
            {idx < steps.length - 1 && (
              <div className="flex-1 h-0.5 bg-slate-200 relative overflow-hidden rounded-full mb-5 -mt-1">
                <motion.div
                  initial={{ width: '0%' }}
                  animate={{ width: isCompleted ? '100%' : '0%' }}
                  transition={{ duration: 0.5, delay: idx * 0.1 }}
                  className="h-full bg-gradient-to-r from-emerald-500 to-emerald-700"
                />
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════════════
// 📏 BASKET SIZE SELECTOR
// ═══════════════════════════════════════════════════════════════════
const BasketSizeSelector = ({
  selectedSize,
  onSelect,
}: {
  selectedSize: string;
  onSelect: (key: string, maxProducts: number, basePrice: number) => void;
}) => (
  <div className="space-y-4">
    <div>
      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
        <Box className="w-4 h-4 text-emerald-700" /> Səbət Ölçüsünü Seçin
      </h3>
      <p className="text-xs text-slate-500 mt-1">
        Nə qədər böyük səbət, o qədər çox məhsul seçimi
      </p>
    </div>

    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {BASKET_SIZE_OPTIONS.map((opt, idx) => {
        const Icon = opt.icon;
        const isSelected = selectedSize === opt.key;
        return (
          <motion.button
            key={opt.key}
            type="button"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.08 }}
            whileHover={{ y: -3, scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelect(opt.key, opt.maxProducts, opt.basePrice)}
            className={`relative p-4 rounded-3xl border-2 transition-all text-left overflow-hidden ${
              isSelected
                ? 'bg-store-surface border-emerald-600 shadow-xl ring-2 ring-emerald-500/20'
                : 'bg-white/70 border-[#D4C3A3] hover:border-emerald-400'
            }`}
          >
            {isSelected && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="absolute top-2 right-2 w-6 h-6 rounded-full bg-emerald-600 flex items-center justify-center text-white shadow-md z-10"
              >
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </motion.div>
            )}

            <div
              className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${opt.color} text-white flex items-center justify-center shadow-md mb-3`}
            >
              <Icon className="w-5 h-5" />
            </div>

            <p className="text-xs font-black text-slate-900 leading-tight">{opt.label}</p>
            <p className="text-[10px] text-slate-500 font-bold mt-0.5">{opt.desc}</p>
            <div className="mt-2 pt-2 border-t border-slate-100 space-y-0.5">
              <p className="text-[10px] font-bold text-slate-500">
                Maks: <span className="text-emerald-800 font-black">{opt.maxProducts}</span>{' '}
                məhsul
              </p>
              <p className="text-[10px] font-bold text-slate-500">
                Baza: <span className="text-amber-700 font-black">+{opt.basePrice}₼</span>
              </p>
              <p className="text-[10px] font-bold text-emerald-700">
                ≈ {((opt.minPrice + opt.basePrice) / opt.persons).toFixed(0)}₼/nəfər
              </p>
            </div>
          </motion.button>
        );
      })}
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════════════
// 🎨 PRODUCT CARD (UNIQUE)
// ═══════════════════════════════════════════════════════════════════
interface ProductSelectCardProps {
  product: Product;
  onAdd: (product: Product, variantId: string | null) => void;
  isInBasket: boolean;
  alreadyCount: number;
  disabled?: boolean;
}

const ProductSelectCard = memo(function ProductSelectCard({
  product,
  onAdd,
  isInBasket,
  alreadyCount,
  disabled,
}: ProductSelectCardProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);

  const variants = product.variants || [];
  const offer = productOffer(product, selectedVariantId ?? undefined);
  const { variant: activeVariant, price } = offer;
  const originalPrice = offer.discountPercent > 0 ? offer.basePrice : null;
  const img = resolveImageUrl(product.images?.[0] || product.image, '/placeholder.jpg');
  const isOutOfStock = !offer.available;

  const handleAddClick = useCallback(() => {
    if (isOutOfStock) {
      toast.error('Bu məhsul stokda yoxdur');
      return;
    }
    if (disabled) {
      toast.error('Səbət limiti doldu!');
      return;
    }
    onAdd(product, selectedVariantId);
  }, [product, selectedVariantId, onAdd, isOutOfStock, disabled]);

  return (
    <article className={`card-product group relative overflow-hidden rounded-2xl border bg-[#fffcf6] shadow-sm sm:rounded-3xl ${isInBasket ? 'border-emerald-600' : 'border-[#d4c3a3]'}`}>
      <div className="card-product-media relative aspect-[4/5] overflow-hidden bg-[#f2ede4] sm:aspect-[5/4]">
        <CardProductImage
          src={img}
          fallback={categoryPhoto({ name: product.name, slug: product.category?.slug })}
          alt={product.name}
          sizes="(max-width: 639px) 46vw, (max-width: 1023px) 29vw, 256px"
        />

        <div className="absolute top-2 left-2 flex flex-col gap-1 z-10">
          {isInBasket && (
            <span
              key={alreadyCount}
              className="card-product-confirmation flex items-center gap-1 rounded-full bg-emerald-800 px-2 py-1 text-[10px] font-bold text-white"
            >
              <Check className="w-3 h-3 stroke-[3]" /> Səbətdə
            </span>
          )}
          {originalPrice && originalPrice > price && (
            <span className="bg-rose-600 text-white text-[10px] font-black px-2 py-1 rounded-full shadow-lg">
              -{Math.round(((originalPrice - price) / originalPrice) * 100)}%
            </span>
          )}
          {product.isFeatured && (
            <span className="bg-amber-400 text-slate-950 text-[10px] font-black px-2 py-1 rounded-full shadow-lg flex items-center gap-1">
              <Award className="w-2.5 h-2.5" /> Hit
            </span>
          )}
        </div>

        {isOutOfStock && (
          <div className="absolute inset-0 bg-slate-950/20 flex items-center justify-center z-10">
            <span className="bg-store-surface text-slate-900 px-3 py-1.5 rounded-full text-xs font-black">
              Stokda Yoxdur
            </span>
          </div>
        )}

        {product.originRegion && (
          <div className="absolute bottom-2 left-2 right-2 z-10 flex w-fit max-w-[calc(100%-1rem)] items-center gap-1 rounded-full bg-[#20392c] px-2 py-1 text-[10px] font-semibold text-white">
            <Mountain className="size-3 shrink-0 text-[#f4d595]" aria-hidden="true" />
            <span className="truncate">{product.originRegion}</span>
          </div>
        )}
      </div>

      <div className="p-3 space-y-2">
        <div>
          <h4 className="text-xs font-black text-slate-900 leading-tight line-clamp-2 min-h-[2rem]">
            {product.name}
          </h4>
          <p className="text-[10px] text-slate-500 font-semibold mt-0.5 truncate">
            {product.unit || 'ədəd'} •{' '}
            {product.weight ? `${product.weight} kq` : 'Standart'}
          </p>
        </div>

        {variants.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {variants.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={activeVariant?.id === v.id}
                onClick={() => setSelectedVariantId(v.id)}
                className={`min-h-11 shrink-0 rounded-lg px-2 text-[11px] font-bold motion-safe:transition motion-safe:active:scale-95 ${
                  activeVariant?.id === v.id
                    ? 'bg-emerald-800 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {v.name}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between pt-1 border-t border-slate-100">
          <div>
            <p key={activeVariant?.id ?? product.id} className="card-product-price text-sm font-black text-slate-900">{formatCurrency(price)}</p>
            {originalPrice && (
              <p className="text-[9px] text-slate-400 line-through font-bold">
                {originalPrice.toFixed(2)} ₼
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleAddClick}
            disabled={isOutOfStock || disabled}
            aria-label={`${product.name} · Səbətə əlavə et`}
            className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#20392c] text-[#fff8e9] shadow-sm motion-safe:transition motion-safe:active:scale-90 hover:bg-emerald-800 disabled:opacity-40"
          >
            <Plus className="size-5" aria-hidden="true" />
          </button>
        </div>

        {isInBasket && alreadyCount > 0 && (
          <div className="text-[10px] font-black text-emerald-800 bg-emerald-50 rounded-lg px-2 py-1 text-center">
            🧺 Səbətdə: {alreadyCount} ədəd
          </div>
        )}
      </div>
    </article>
  );
});

// ═══════════════════════════════════════════════════════════════════
// 🔍 PRODUCT FILTER
// ═══════════════════════════════════════════════════════════════════
const ProductFilterPanel = ({
  search,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  categories,
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  totalCount,
  selectedCount,
}: {
  search: string;
  onSearchChange: (v: string) => void;
  selectedCategory: string;
  onCategoryChange: (v: string) => void;
  categories: Category[];
  sortBy: string;
  onSortChange: (v: string) => void;
  viewMode: 'grid' | 'list';
  onViewModeChange: (v: 'grid' | 'list') => void;
  totalCount: number;
  selectedCount: number;
}) => (
  <div className="space-y-3">
    <div className="flex flex-col sm:flex-row gap-2.5">
      <div className="relative flex-1">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Məhsul, kateqoriya, mənşə axtar..."
          className="w-full pl-10 pr-4 py-2.5 bg-store-surface border-2 border-[#D4C3A3] rounded-2xl text-xs font-bold outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-500/10 shadow-sm transition"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex gap-2">
        <select
          value={selectedCategory}
          onChange={(e) => onCategoryChange(e.target.value)}
          className="px-3 py-2.5 bg-store-surface border-2 border-[#D4C3A3] rounded-2xl text-xs font-black text-slate-800 outline-none focus:border-emerald-700 cursor-pointer"
        >
          <option value="">Bütün Kateqoriyalar</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value)}
          className="px-3 py-2.5 bg-store-surface border-2 border-[#D4C3A3] rounded-2xl text-xs font-black text-slate-800 outline-none focus:border-emerald-700 cursor-pointer"
        >
          <option value="popular">Populyar</option>
          <option value="price_asc">Qiymət ↑</option>
          <option value="price_desc">Qiymət ↓</option>
          <option value="name">Ad A-Z</option>
        </select>

        <div className="flex bg-store-surface border-2 border-[#D4C3A3] rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => onViewModeChange('grid')}
            className={`p-2.5 transition ${
              viewMode === 'grid' ? 'bg-emerald-900 text-white' : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <Grid3x3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('list')}
            className={`p-2.5 transition ${
              viewMode === 'list' ? 'bg-emerald-900 text-white' : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>

    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
      <span>
        <strong className="text-slate-900">{totalCount}</strong> məhsul tapıldı
      </span>
      <span className="flex items-center gap-1.5">
        <Package2 className="w-3 h-3 text-emerald-700" />
        Səbətdə: <strong className="text-emerald-800">{selectedCount}</strong>
      </span>
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════════════
// ✨ AUTO-FILL — büdcəyə görə avtomatik doldurma
// ═══════════════════════════════════════════════════════════════════
const BUILDER_PRODUCT_BATCH = 18;
const AUTO_FILL_PRESETS = [50, 80, 120, 200];

const AutoFillCard = ({
  onAutoFill,
  disabled,
}: {
  onAutoFill: (budget: number) => void;
  disabled?: boolean;
}) => {
  const [budget, setBudget] = useState(80);
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-slate-900 p-5 sm:p-6 text-white border-2 border-emerald-700 shadow-xl"
      style={{ backgroundImage: `url("${JUTE_FABRIC_SVG}")` }}
    >
      <div className="relative space-y-4">
        <div className="flex items-center gap-3">
          <div className="relative size-16 shrink-0 overflow-hidden rounded-2xl">
            <Image src="/images/home/yaylaq-breakfast-v2.jpg" alt="" fill sizes="64px" className="object-cover" />
          </div>
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider">Avtomatik doldur</h3>
            <p className="text-[11px] text-emerald-200/80 font-medium">
              Büdcənizi seçin — sistem uyğun məhsulları özü əlavə edir
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {AUTO_FILL_PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setBudget(p)}
              aria-pressed={budget === p}
              className={`min-h-11 px-4 py-1.5 rounded-full text-[11px] font-black transition border ${
                budget === p
                  ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-lg'
                  : 'bg-white/10 text-store-on-dark border-white/15 hover:bg-white/20'
              }`}
            >
              {p}₼
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <input
            type="range"
            min={30}
            max={300}
            step={5}
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
            className="w-full accent-amber-400 h-2 cursor-pointer"
            aria-label="Büdcə"
          />
          <div className="flex justify-between text-[10px] font-bold text-emerald-300/70">
            <span>30₼</span>
            <span className="text-amber-300 text-sm font-black">{budget}₼</span>
            <span>300₼</span>
          </div>
        </div>

        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => onAutoFill(budget)}
          disabled={disabled}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-500 hover:to-orange-600 text-slate-950 font-black text-xs uppercase tracking-wider py-3.5 shadow-lg disabled:opacity-50 transition"
        >
          <Sparkles className="w-4 h-4" /> Səbəti doldur
        </motion.button>
      </div>
    </motion.div>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🧺 LIVE BASKET PREVIEW (ULTIMATE)
// ═══════════════════════════════════════════════════════════════════
const LiveBasketPreview = ({
  items,
  theme,
  gifts,
  deliverySpeed,
  subtotal,
  basePrice,
  giftsTotal,
  deliveryPrice,
  deliveryEstimate,
  totalPrice,
  onUpdateQty,
  onRemove,
  onClearAll,
  onCheckout,
  maxProducts,
  isSaving,
  onSave,
}: {
  items: BuilderTemplateItem[];
  basketSize: string;
  theme: string;
  gifts: string[];
  deliverySpeed: string;
  subtotal: number;
  basePrice: number;
  giftsTotal: number;
  deliveryPrice: number;
  /** Sifariş səviyyəli çatdırılma haqqının təxmini (checkout-da server yoxlayır) */
  deliveryEstimate: number;
  totalPrice: number;
  onUpdateQty: (idx: number, delta: number) => void;
  onRemove: (idx: number) => void;
  onClearAll: () => void;
  onCheckout: () => void;
  maxProducts: number;
  isSaving: boolean;
  onSave: () => void;
}) => {
  const [showDetails, setShowDetails] = useState(true);
  const isEmpty = items.length === 0;
  const isOverLimit = items.length > maxProducts;
  const themeObj = BASKET_THEMES.find((t) => t.key === theme);
  const deliveryObj = DELIVERY_SPEED_OPTIONS.find((d) => d.key === deliverySpeed);
  const deliverySubtotal = subtotal + basePrice + giftsTotal + deliveryPrice;
  const threshold = useApp(state => state.storefrontConfig.freeShippingThreshold);
  const { remaining: freeRemaining, percent: freeProgress } = deliveryProgress(deliverySubtotal, threshold);

  return (
    <div className="bg-store-surface rounded-[2rem] border-2 border-[#7A5932] shadow-2xl overflow-hidden sticky top-24">
      <div
        className="p-5 bg-gradient-to-br from-emerald-900 via-emerald-800 to-slate-900 text-white relative overflow-hidden"
        style={{ backgroundImage: `url("${WICKER_PATTERN_SVG}")` }}
      >
        <div className="relative z-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <motion.div
                animate={{ rotate: [0, -5, 5, 0] }}
                transition={{ duration: 3, repeat: Infinity }}
                className="w-11 h-11 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg"
              >
                <ShoppingCart className="w-5 h-5" />
              </motion.div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                  Canlı Səbət
                </p>
                <p className="text-sm font-black">{items.length} məhsul</p>
              </div>
            </div>

            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="p-1.5 bg-white/10 hover:bg-white/20 rounded-xl transition"
                title="Səbəti təmizlə"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {isOverLimit && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="mt-2 bg-rose-600/90 rounded-xl px-3 py-1.5 text-[10px] font-black flex items-center gap-1.5"
            >
              <Flame className="w-3 h-3" /> Limit aşıldı! Maks: {maxProducts}
            </motion.div>
          )}
        </div>
      </div>

      <div className="p-4 space-y-3 max-h-[280px] overflow-y-auto">
        {isEmpty ? (
          <div className="py-8 text-center space-y-3">
            <motion.div
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 2, repeat: Infinity }}
              className="w-16 h-16 mx-auto rounded-full bg-slate-100 flex items-center justify-center"
            >
              <Inbox className="w-8 h-8 text-slate-300" />
            </motion.div>
            <p className="text-xs font-black text-slate-700">Səbətiniz Boşdur</p>
            <p className="text-[10px] text-slate-500 px-4">
              Sol tərəfdən kənd məhsullarını seçin
            </p>
          </div>
        ) : (
          <AnimatePresence>
            {items.map((item, idx) => (
              <motion.div
                key={`${item.productId}-${item.variantId || 'default'}-${idx}`}
                layout
                initial={{ opacity: 0, x: -20, height: 0 }}
                animate={{ opacity: 1, x: 0, height: 'auto' }}
                exit={{ opacity: 0, x: 20, height: 0 }}
                className="flex items-center gap-2.5 p-2 bg-[#FAF7F2] rounded-2xl border border-[#E3D7C3]"
              >
                <div className="w-10 h-10 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                  <Image
                    src={resolveImageUrl(item.image, '/placeholder.jpg')}
                    alt={item.productName}
                    width={40}
                    height={40}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-black text-slate-900 truncate">
                    {item.productName}
                  </p>
                  <p className="text-[10px] text-emerald-800 font-bold">
                    {(item.unitPrice * item.quantity).toFixed(2)} ₼
                  </p>
                </div>

                <div className="flex items-center bg-store-surface rounded-xl p-0.5 border border-ui-line shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateQty(idx, -1)}
                    className="w-6 h-6 rounded-md flex items-center justify-center text-slate-600 hover:bg-slate-100"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-6 text-center text-[10px] font-black text-slate-900">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateQty(idx, 1)}
                    className="w-6 h-6 rounded-md flex items-center justify-center text-slate-600 hover:bg-slate-100"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onRemove(idx)}
                  className="p-1 text-slate-400 hover:text-rose-500 transition shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>

      <div className="px-4 pb-4 space-y-2.5">
        <button
          type="button"
          onClick={() => setShowDetails(!showDetails)}
          className="w-full flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500 hover:text-slate-800 transition py-1"
        >
          <span>Qiymət Xülasəsi</span>
          {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        <AnimatePresence>
          {showDetails && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-1.5 overflow-hidden"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-600">Məhsullar</span>
                <span className="font-black text-slate-900">{subtotal.toFixed(2)} ₼</span>
              </div>

              {basePrice > 0 && (
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-600 flex items-center gap-1">
                    <Box className="w-3 h-3" /> Səbət Baza
                  </span>
                  <span className="font-black text-slate-900">{basePrice.toFixed(2)} ₼</span>
                </div>
              )}

              {giftsTotal > 0 && (
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-600 flex items-center gap-1">
                    <Gift className="w-3 h-3" /> Hədiyyələr ({gifts.length})
                  </span>
                  <span className="font-black text-slate-900">{giftsTotal.toFixed(2)} ₼</span>
                </div>
              )}

              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-600 flex items-center gap-1">
                  <Truck className="w-3 h-3" />
                  {deliveryObj?.label || 'Standart'} çatdırılma
                </span>
                <span
                  className={`font-black ${
                    deliveryPrice === 0 ? 'text-emerald-700' : 'text-slate-900'
                  }`}
                >
                  {deliveryPrice === 0 ? 'PULSUZ' : `+${deliveryPrice.toFixed(2)} ₼`}
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-600 flex items-center gap-1">
                  <Package2 className="w-3 h-3" /> Sifariş çatdırılması
                </span>
                <span className={`font-black ${deliveryEstimate === 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                  {deliveryEstimate === 0 ? 'PULSUZ' : `+${deliveryEstimate.toFixed(2)} ₼`}
                </span>
              </div>

              {!isEmpty && deliveryEstimate > 0 && (
                <div className="pt-1">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1">
                    <span>Pulsuz çatdırılma üçün</span>
                    <span className="text-emerald-800">{freeRemaining.toFixed(2)} ₼ qaldı</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-700"
                      initial={false}
                      animate={{ width: `${freeProgress}%` }}
                      transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                    />
                  </div>
                </div>
              )}
              {!isEmpty && deliveryEstimate === 0 && deliverySpeed === 'standard' && (
                <p className="text-[10px] font-black text-emerald-700 flex items-center gap-1">
                  <Check className="w-3 h-3 stroke-[3]" /> Bu səbət pulsuz çatdırılma həddini ötdü
                </p>
              )}
              <p className="text-[9px] text-slate-400 font-medium">
                Çatdırılma haqqı ünvan seçiminə görə sifariş zamanı dəqiqləşdirilir; mağazadan götürmə pulsuzdur.
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="pt-2.5 border-t-2 border-slate-100">
          <div className="flex items-baseline justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              Ümumi
            </span>
            <div className="text-right">
              <motion.p
                key={totalPrice}
                initial={{ scale: 1.1, color: '#10b981' }}
                animate={{ scale: 1, color: '#0f172a' }}
                className="text-2xl font-black text-slate-950 tracking-tight"
              >
                {totalPrice.toFixed(2)}
                <span className="text-xs ml-1 text-emerald-800">₼</span>
              </motion.p>
              {themeObj && (
                <p className="text-[9px] font-bold text-slate-500 mt-0.5">
                  {themeObj.icon} {themeObj.label}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onCheckout}
            disabled={isEmpty || isOverLimit || isSaving}
            className="w-full py-3 storefront-buy-button font-black text-xs uppercase tracking-wider disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Yadda saxlanılır...
              </>
            ) : (
              <>
                <ShoppingCart className="w-4 h-4" />
                Səbətə Əlavə Et
              </>
            )}
          </motion.button>

          <button
            type="button"
            onClick={onSave}
            disabled={isEmpty}
            className="w-full py-2.5 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-950 border-2 border-amber-300 font-black text-[11px] uppercase tracking-wider transition flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <Save className="w-3.5 h-3.5" />
            Şablon Kimi Saxla
          </button>
        </div>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎨 THEME SELECTOR
// ═══════════════════════════════════════════════════════════════════
const ThemeSelector = ({
  selectedTheme,
  onSelect,
}: {
  selectedTheme: string;
  onSelect: (key: string) => void;
}) => (
  <div className="space-y-3">
    <div>
      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
        <Wand2 className="w-4 h-4 text-emerald-700" /> Səbət Dizaynı
      </h3>
      <p className="text-xs text-slate-500 mt-0.5">Kənd səbətinizin xarici görünüşü</p>
    </div>

    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      {BASKET_THEMES.map((t) => {
        const isSelected = selectedTheme === t.key;
        return (
          <motion.button
            key={t.key}
            type="button"
            whileHover={{ y: -2, scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelect(t.key)}
            className={`p-3 rounded-2xl border-2 text-center transition-all ${
              isSelected
                ? 'bg-store-surface border-emerald-600 shadow-md ring-2 ring-emerald-500/20'
                : 'bg-white/70 border-[#D4C3A3] hover:border-emerald-400'
            }`}
          >
            <div className="text-2xl mb-1">{t.icon}</div>
            <p className="text-[10px] font-black text-slate-900">{t.label}</p>
            <p className="text-[9px] text-slate-500 mt-0.5">{t.desc}</p>
          </motion.button>
        );
      })}
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════════════
// 🎁 GIFT SELECTOR
// ═══════════════════════════════════════════════════════════════════
const GiftSelector = ({
  selectedGifts,
  onToggle,
}: {
  selectedGifts: string[];
  onToggle: (key: string) => void;
}) => (
  <div className="space-y-3">
    <div>
      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
        <Gift className="w-4 h-4 text-emerald-700" /> Hədiyyə Əlavələri
      </h3>
      <p className="text-xs text-slate-500 mt-0.5">Səbətinizi xüsusi etmək üçün əlavələr</p>
    </div>

    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {GIFT_OPTIONS.map((g) => {
        const isSelected = selectedGifts.includes(g.key);
        return (
          <motion.button
            key={g.key}
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onToggle(g.key)}
            className={`p-2.5 rounded-2xl border-2 text-left transition-all relative overflow-hidden ${
              isSelected
                ? 'bg-emerald-50 border-emerald-600 shadow-sm'
                : 'bg-store-surface border-[#D4C3A3] hover:border-emerald-400'
            }`}
          >
            {isSelected && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-600 flex items-center justify-center"
              >
                <Check className="w-3 h-3 text-white stroke-[3]" />
              </motion.div>
            )}
            <div className="text-xl mb-1">{g.icon}</div>
            <p className="text-[10px] font-black text-slate-900 leading-tight">{g.label}</p>
            <p className="text-[9px] font-bold mt-0.5 text-emerald-800">
              {g.price === 0 ? 'Pulsuz' : `+${g.price}₼`}
            </p>
          </motion.button>
        );
      })}
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════════════
// 🚚 DELIVERY SPEED SELECTOR
// ═══════════════════════════════════════════════════════════════════
const DeliverySpeedSelector = ({
  selectedSpeed,
  onSelect,
}: {
  selectedSpeed: string;
  onSelect: (key: string) => void;
}) => (
  <div className="space-y-3">
    <div>
      <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
        <Truck className="w-4 h-4 text-emerald-700" /> Çatdırılma Sürəti
      </h3>
      <p className="text-xs text-slate-500 mt-0.5">Səbətinizin çatdırılma müddəti</p>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      {DELIVERY_SPEED_OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const isSelected = selectedSpeed === opt.key;
        return (
          <motion.button
            key={opt.key}
            type="button"
            whileHover={{ y: -2, scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelect(opt.key)}
            className={`p-3 rounded-2xl border-2 text-left transition-all ${
              isSelected
                ? 'bg-store-surface border-emerald-600 shadow-md ring-2 ring-emerald-500/20'
                : 'bg-white/70 border-[#D4C3A3] hover:border-emerald-400'
            }`}
          >
            <div className="flex items-center gap-2 mb-1">
              <Icon className={`w-4 h-4 ${isSelected ? 'text-emerald-700' : 'text-slate-400'}`} />
              <p className="text-[11px] font-black text-slate-900">{opt.label}</p>
            </div>
            <p className="text-[9px] text-slate-500 font-bold">{opt.desc}</p>
            <p
              className={`text-[10px] font-black mt-1 ${
                opt.price === 0 ? 'text-emerald-700' : 'text-amber-800'
              }`}
            >
              {opt.price === 0 ? 'PULSUZ' : `+${opt.price}₼`}
            </p>
          </motion.button>
        );
      })}
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════════════
// 🧺 BAZA SƏBƏT PREVIEW — “Səbətdən fərdiləşdir” girişində tərkib zolağı
// ═══════════════════════════════════════════════════════════════════
function BaseBasketPreview({ draft, onClear }: { draft: BasketStoreDraft | null; onClear: () => void }) {
  const items = (draft?.items || []).slice(0, 8);
  if (!draft?.baseBasketId || items.length === 0) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-3xl border-2 border-amber-200/80 bg-gradient-to-br from-amber-50 via-[#FFF9EE] to-orange-50 p-4 shadow-lg shadow-amber-900/5"
    >
      <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-amber-300/20 blur-2xl" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-amber-800">
            <Sparkles className="h-3.5 w-3.5" /> Baza mənbə · {draft.basketName || 'Səbət'}
          </p>
          <p className="mt-1 text-xs font-bold text-amber-950/80">
            {items.length}+ məhsulun tərkibi yükləndi — istədiyinizi çıxarın, yerinə dağ neməti əlavə edin.
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="shrink-0 rounded-full border border-amber-300 bg-white/70 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-amber-900 transition hover:bg-amber-100"
        >
          Yeni layihə
        </button>
      </div>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
        {items.map((it: BuilderTemplateItem, idx: number) => (
          <motion.div
            key={`${it.productId}-${it.variantId}-${idx}`}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: idx * 0.05 }}
            className="group flex w-[104px] shrink-0 items-center gap-2 rounded-2xl border border-amber-200/70 bg-store-surface/90 p-1.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-[#F3EDE2]">
              <Image src={it.image || '/placeholder.jpg'} alt={it.productName || ''} fill className="object-cover transition-transform duration-500 group-hover:scale-110" sizes="44px" />
              <span className="absolute -bottom-0.5 -right-0.5 rounded-full bg-slate-950/85 px-1.5 py-0.5 text-[8px] font-black text-white">×{it.quantity}</span>
            </div>
            <div className="min-w-0">
              <p className="truncate text-[10px] font-black leading-tight text-slate-900">{it.productName}</p>
              <p className="text-[9px] font-bold text-emerald-800">{Number(it.unitPrice || 0).toFixed(0)}₼</p>
            </div>
          </motion.div>
        ))}
        {(draft.items?.length || 0) > 8 && (
          <div className="flex w-[64px] shrink-0 items-center justify-center rounded-2xl border border-dashed border-amber-300 bg-amber-100/50 text-[10px] font-black text-amber-900">
            +{draft.items.length - 8}
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// 📱 MOBILE BASKET SHEET — aşağıdan açılan səbət paneli (mobil)
// ═══════════════════════════════════════════════════════════════════
const MobileBasketSheet = ({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemove,
  onClearAll,
  subtotal,
  totalPrice,
  onCheckout,
  isSaving,
}: {
  open: boolean;
  onClose: () => void;
  items: BuilderTemplateItem[];
  onUpdateQty: (idx: number, delta: number) => void;
  onRemove: (idx: number) => void;
  onClearAll: () => void;
  subtotal: number;
  totalPrice: number;
  onCheckout: () => void;
  isSaving: boolean;
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] lg:hidden"
            aria-hidden="true"
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            role="dialog"
            aria-modal="true"
            aria-label="Səbət detalları"
            className="fixed inset-x-0 bottom-0 z-50 lg:hidden rounded-t-[2rem] bg-[#FAF7F2] border-t-2 border-[#7A5932] shadow-2xl flex flex-col max-h-[80vh]"
          >
            <div className="flex justify-center pt-2.5 pb-1">
              <div className="h-1 w-10 rounded-full bg-slate-300" />
            </div>
            <div className="flex items-center justify-between px-5 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-800">Canlı Səbət</p>
                <p className="text-sm font-black text-slate-900">{items.length} məhsul · {totalPrice.toFixed(2)} ₼</p>
              </div>
              <div className="flex items-center gap-1">
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAll}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                    aria-label="Səbəti təmizlə"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-xl text-slate-500 hover:bg-slate-200/70 transition"
                  aria-label="Bağla"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 pb-3 space-y-2 [scrollbar-width:thin]">
              <AnimatePresence initial={false}>
                {items.map((item, idx) => (
                  <motion.div
                    key={`${item.productId}-${item.variantId || 'default'}-${idx}`}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 24, height: 0, marginBottom: 0 }}
                    className="flex items-center gap-3 p-2.5 bg-store-surface rounded-2xl border border-[#E3D7C3] shadow-sm"
                  >
                    <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                      <Image
                        src={resolveImageUrl(item.image, '/placeholder.jpg')}
                        alt={item.productName}
                        width={48}
                        height={48}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-black text-slate-900 truncate">{item.productName}</p>
                      <p className="text-[10px] font-bold text-emerald-800">
                        {(item.unitPrice * item.quantity).toFixed(2)} ₼
                        <span className="text-slate-400 font-semibold"> · {item.unit}</span>
                      </p>
                    </div>
                    <div className="flex items-center bg-[#FAF7F2] rounded-xl p-0.5 border border-ui-line shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(idx, -1)}
                        aria-label={`${item.productName} miqdarını azalt`}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 active:scale-90 transition"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center text-xs font-black text-slate-900 tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(idx, 1)}
                        aria-label={`${item.productName} miqdarını artır`}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 active:scale-90 transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(idx)}
                      aria-label={`${item.productName} sil`}
                      className="p-2 text-slate-400 hover:text-rose-500 transition shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
              {items.length === 0 && (
                <p className="py-8 text-center text-xs font-bold text-slate-400">Səbət boşdur</p>
              )}
            </div>

            <div className="border-t border-[#E3D7C3] bg-white/80 backdrop-blur px-5 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500">Məhsullar cəmi</span>
                <span className="text-sm font-black text-slate-900 tabular-nums">{subtotal.toFixed(2)} ₼</span>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => { onClose(); onCheckout(); }}
                disabled={isSaving || items.length === 0}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-800 to-green-800 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-emerald-800/30 disabled:opacity-40 flex items-center justify-center gap-2"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingCart className="w-4 h-4" />}
                {isSaving ? 'Yadda saxlanılır...' : 'Səbətə Əlavə Et'}
              </motion.button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 MAIN PAGE
// ═══════════════════════════════════════════════════════════════════
export default function UltimateBasketBuilderPage() {
  const router = useRouter();
  const storeProducts = useApp(state => state.products);
  const storeCategories = useApp(state => state.categories);
  const catalog = useProgressiveStorefrontCatalog<{ products: Product[]; categories: Category[]; pagination?: CatalogPagination }>({ products: [], categories: [] });
  const allProducts = catalog.data?.pagination ? catalog.data.products : storeProducts;
  const categories = catalog.data?.pagination ? catalog.data.categories : storeCategories;
  const catalogIncomplete = Boolean(catalog.data?.pagination?.hasMore);
  const addItem = useBasketStore((s) => s.addItem);
  const builderDraft = useBasketStore((s) => s.builderDraft);

  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [selectedCategory, setSelectedCategory] = useState('');
  const browserSearch = useBrowserSearch();
  const regionId = regionById(new URLSearchParams(browserSearch).get('region'))?.id ?? '';
  const [sortBy, setSortBy] = useState('popular');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [basketSize, setBasketSize] = useState<string>('medium');
  const [maxProducts, setMaxProducts] = useState<number>(CUSTOM_SIZES.medium.maxProducts);
  const [basePrice, setBasePrice] = useState<number>(CUSTOM_SIZES.medium.basePrice);
  const [theme, setTheme] = useState('classic');
  const [gifts, setGifts] = useState<string[]>(['card']);
  const [deliverySpeed, setDeliverySpeed] = useState('standard');

  const [basketItems, setBasketItems] = useState<BuilderTemplateItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const rawTemplate = useStoredText(BUILDER_TEMPLATE_KEY);
  const [templateTime] = useState(Date.now);
  const [savedTemplateOverride, setSavedTemplate] = useState<BuilderTemplate | null>();
  const savedTemplate = savedTemplateOverride === undefined
    ? parseBuilderTemplate(rawTemplate, templateTime)
    : savedTemplateOverride;

  const { pieces, fire: fireConfetti } = useConfetti();

  const [appliedDraft, setAppliedDraft] = useState<typeof builderDraft>(null);
  if (appliedDraft !== builderDraft) {
    setAppliedDraft(builderDraft);
    if (builderDraft?.items.length) {
      setBasketItems(builderDraft.items.map(item => ({
        ...item,
        image: resolveImageUrl(item.image, '/placeholder.jpg'),
      })));
      const size = BASKET_SIZE_OPTIONS.find(option =>
        option.maxProducts >= Math.max(CUSTOM_SIZES.medium.maxProducts, builderDraft.items.length),
      );
      if (size) {
        setBasketSize(size.key);
        setMaxProducts(size.maxProducts);
        setBasePrice(size.basePrice);
      }
    }
  }

  const [productWindow, setProductWindow] = useState({ key: '', count: BUILDER_PRODUCT_BATCH });
  const filterKey = JSON.stringify([deferredSearchTerm, selectedCategory, sortBy, regionId, viewMode]);
  const visibleProductCount = productWindow.key === filterKey ? productWindow.count : BUILDER_PRODUCT_BATCH;

  const filteredProducts = useMemo(() => {
    const query = deferredSearchTerm.trim().toLocaleLowerCase('az');
    const result = allProducts.filter(product =>
      !product.archived && (!('isActive' in product) || product.isActive !== false) &&
      matchesRegion(product.originRegion, regionId) &&
      (!selectedCategory || product.categoryId === selectedCategory) &&
      (!query || [product.name, product.originRegion, ...(product.tags ?? [])]
        .some(value => value?.toLocaleLowerCase('az').includes(query)))
    );
    if (sortBy === 'name') return result.sort((a, b) => a.name.localeCompare(b.name, 'az'));
    if (sortBy === 'price_asc' || sortBy === 'price_desc') {
      const direction = sortBy === 'price_asc' ? 1 : -1;
      return result.map(product => ({ product, offer: productOffer(product) }))
        .sort((a, b) => Number(b.offer.available) - Number(a.offer.available) || direction * (a.offer.price - b.offer.price))
        .map(({ product }) => product);
    }
    // 'popular' — satılan say + reytinq + endirim aktivliyi üzrə
    return result
      .map(product => ({ product, offer: productOffer(product) }))
      .sort((a, b) =>
        Number(b.product.soldCount ?? 0) - Number(a.product.soldCount ?? 0)
        || avgRating(b.product) - avgRating(a.product)
        || Number(b.offer.discountPercent > 0) - Number(a.offer.discountPercent > 0)
        || a.product.name.localeCompare(b.product.name, 'az'))
      .map(({ product }) => product);
  }, [allProducts, deferredSearchTerm, selectedCategory, sortBy, regionId]);

  const selectedProductIds = useMemo(
    () => new Set(basketItems.map((i) => i.productId)),
    [basketItems]
  );

  const itemCountsByProduct = useMemo(() => {
    const map = new Map<string, number>();
    basketItems.forEach((i) => {
      map.set(i.productId, (map.get(i.productId) || 0) + i.quantity);
    });
    return map;
  }, [basketItems]);

  // Checkout validasiyası üçün variantId → cari stok (O(1) lookup)
  const variantStockById = useMemo(() => {
    const map = new Map<string, number>();
    for (const product of allProducts) {
      for (const variant of product.variants ?? []) {
        map.set(variant.id, Number(variant.stock ?? 0));
      }
    }
    return map;
  }, [allProducts]);

  const subtotal = useMemo(() => {
    return basketItems.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0);
  }, [basketItems]);

  const giftsTotal = useMemo(() => {
    return gifts.reduce((acc, key) => {
      const gift = GIFT_OPTIONS.find((g) => g.key === key);
      return acc + (gift?.price || 0);
    }, 0);
  }, [gifts]);

  // Sürət əlavəsi (ekspres/həmin gün) — customExtrasPrice-ın tərkib hissəsidir
  const deliveryPrice = SPEED_PRICES[deliverySpeed as keyof typeof SPEED_PRICES] ?? 0;

  const totalPrice = subtotal + customExtrasPrice(basketSize, gifts, deliverySpeed);
  // Sifariş səviyyəli çatdırılma haqqının təxmini — server checkout-da yoxlayır
  const threshold = configuredFreeDeliveryThreshold(useApp(state => state.storefrontConfig.freeShippingThreshold));
  const policy = useApp(state => state.storefrontConfig.deliveryPolicy);
  const deliveryEstimate = estimateDelivery(totalPrice, threshold, policy).fee;

  // Stabil ref — handleAddProduct-un asılılığı olmadan cart dəyişiklikləri
  // bütün məhsul kartlarını yenidən render etdirmir (memo(ProductSelectCard)).
  const basketItemsRef = useRef(basketItems);
  useEffect(() => {
    basketItemsRef.current = basketItems;
  }, [basketItems]);

  const handleAddProduct = useCallback(
    (product: Product, variantId: string | null) => {
      const { variant, available, price: unitPrice, stock } = productOffer(product, variantId ?? undefined);
      if (!available || !variant) {
        toast.error('Məhsul stokda yoxdur');
        return;
      }
      const current = basketItemsRef.current;
      const existing = current.find(item => item.productId === product.id && item.variantId === variant.id);
      if (!existing && current.length >= maxProducts) {
        toast.error(`Səbət limiti (${maxProducts}) dolub. Ölçünü dəyişin.`);
        return;
      }
      if (remainingPackQuantity(stock, existing?.quantity ?? 0) === 0) {
        toast.error('Mövcud stok həddinə çatdınız.');
        return;
      }

      const newItem: BuilderTemplateItem = {
        productId: product.id,
        variantId: variant.id ?? null,
        productName: product.name,
        unitPrice,
        quantity: 1,
        stock,
        unit: product.unit || 'ədəd',
        image: resolveImageUrl(product.images?.[0] || product.image, '/placeholder.jpg'),
        originRegion: product.originRegion ?? undefined,
      };

      setBasketItems((prev) => {
        const existingIdx = prev.findIndex(
          (i) => i.productId === newItem.productId && i.variantId === newItem.variantId
        );
        if (existingIdx >= 0) {
          const copy = [...prev];
          copy[existingIdx] = {
            ...copy[existingIdx],
            quantity: copy[existingIdx].quantity + Math.min(1, remainingPackQuantity(stock, copy[existingIdx].quantity)),
          };
          return copy;
        }
        return [...prev, newItem];
      });

      toast.success(`${product.name} səbətə əlavə edildi!`, {
        icon: '🌾',
        duration: 1500,
      });
    },
    [maxProducts, setBasketItems]
  );

  // Büdcəyə görə avtomatik doldurma — stokda olan məhsullardan yaşıyan qiymətə uyğun seçim
  const handleAutoFill = useCallback(
    (budget: number) => {
      const extras = customExtrasPrice(basketSize, gifts, deliverySpeed);
      if (!Number.isFinite(budget) || budget < 0) {
        toast.error('Büdcəni düzgün daxil edin.');
        return;
      }
      const remaining = moneyCents(budget) - moneyCents(subtotal) - moneyCents(extras);
      if (remaining <= 0) {
        toast.error('Səbət büdcəsinə yer qalmayıb.');
        return;
      }

      const recommendations = suggestBasketProducts(filteredProducts,
        new Set(basketItems.map(item => item.productId)), remaining, maxProducts - basketItems.length);
      const additions = recommendations.map(({ product, variant, priceCents }) => ({
        productId: product.id,
        variantId: variant.id ?? null,
        productName: product.name,
        unitPrice: priceCents / 100,
        quantity: 1,
        stock: variant.stock ?? 0,
        unit: product.unit || 'ədəd',
        image: resolveImageUrl(product.images?.[0] || product.image, '/placeholder.jpg'),
        originRegion: product.originRegion ?? undefined,
      }));
      const spent = recommendations.reduce((sum, item) => sum + item.priceCents, 0) / 100;

      if (additions.length === 0) {
        toast.error('Bu büdcəyə uyğun məhsul tapılmadı — filtrleri dəyişin', { icon: '🔍' });
        return;
      }

      const accepted = additions.filter(item => !basketItems.some(current => current.productId === item.productId))
        .slice(0, Math.max(0, maxProducts - basketItems.length));
      if (!accepted.length) {
        toast.error('Bu büdcəyə uyğun məhsul tapılmadı — filtrleri dəyişin', { icon: '🔍' });
        return;
      }
      setBasketItems(previous => [...previous, ...accepted
        .filter(item => !previous.some(current => current.productId === item.productId))
        .slice(0, Math.max(0, maxProducts - previous.length))]);
      fireConfetti();
      toast.success(`Avtomatik dolduruldu: ${accepted.length} məhsul (~${spent.toFixed(2)}₼)`, {
        icon: '✨',
        duration: 2500,
      });
    },
    [filteredProducts, basketItems, maxProducts, subtotal, basketSize, gifts, deliverySpeed, fireConfetti, setBasketItems]
  );

  const handleUpdateQty = useCallback((idx: number, delta: number) => {
    setBasketItems((prev) =>
      prev
        .map((item, i) => {
          if (i !== idx) return item;
          // Stok məlumatı yoxdursa/lazımsızdırsa yalnız MAX_LINE_QUANTITY ilə məhdudlaşdır
          const cap = Number.isFinite(item.stock) && item.stock > 0
            ? Math.min(MAX_LINE_QUANTITY, Math.floor(item.stock))
            : MAX_LINE_QUANTITY;
          return { ...item, quantity: Math.min(cap, Math.max(0, item.quantity + delta)) };
        })
        .filter((i) => i.quantity > 0)
    );
  }, [setBasketItems]);

  const handleRemove = useCallback((idx: number) => {
    setBasketItems((prev) => prev.filter((_, i) => i !== idx));
    toast.success('Məhsul çıxarıldı', { icon: '🗑️', duration: 1200 });
  }, [setBasketItems]);

  const handleClearAll = useCallback(() => {
    if (basketItems.length === 0) return;
    if (!confirm('Bütün məhsulları silmək istəyirsiniz?')) return;
    setBasketItems([]);
    toast.success('Səbət təmizləndi', { icon: '🧹' });
  }, [basketItems.length, setBasketItems]);

  const handleSelectSize = useCallback(
    (key: string, max: number, base: number) => {
      setBasketSize(key);
      setMaxProducts(max);
      setBasePrice(base);
      if (basketItems.length > max) {
        toast.error(
          `Yeni ölçü üçün maks ${max} məhsul. ${basketItems.length - max} məhsul çıxarılmalıdır.`,
          { icon: '⚠️' }
        );
      }
    },
    [basketItems.length, setBasketSize, setMaxProducts, setBasePrice]
  );

  const handleToggleGift = useCallback((key: string) => {
    setGifts((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }, [setGifts]);

  const handleCheckout = useCallback(async () => {
    if (basketItems.length === 0) {
      toast.error('Səbət boşdur!');
      return;
    }

    if (basketItems.length > maxProducts) { toast.error('Səbət ölçüsünün limiti aşılıb'); return; }
    const invalid = basketItems.some(i => !i.variantId || !Number.isInteger(i.quantity) || i.quantity < 1 ||
      i.quantity > (variantStockById.get(i.variantId) ?? 0));
    if (invalid) { toast.error('Məhsul miqdarını və stokunu yenidən yoxlayın'); return; }
    setIsSaving(true);

    try {
      const themeObj = BASKET_THEMES.find((t) => t.key === theme);
      const sizeObj = BASKET_SIZE_OPTIONS.find((s) => s.key === basketSize);
      const deliveryObj = DELIVERY_SPEED_OPTIONS.find((d) => d.key === deliverySpeed);

      // 🔥 TAM SƏBƏT BİR ELEMENT KİMİ
      const added = addItem({
        basketId: `custom-${Date.now()}`,
        variantId: `custom-${basketSize}`,
        basketName: `Fərdi Səbət (${sizeObj?.label || 'Orta'})`,
        variantName: `${basketSize.toUpperCase()} • ${themeObj?.label || 'Klassik'}`,
        description: `${basketItems.length} fərdi seçilmiş məhsul • ${
          sizeObj?.label || 'Orta ölçü'
        }`,
        origin: 'Gədəbəy',
        price: totalPrice,
        originalPrice: undefined,
        discountPercent: 0,
        quantity: 1,
        image: basketItems[0]?.image || '/placeholder.jpg',
        stock: Math.min(MAX_LINE_QUANTITY, ...basketItems.map(i =>
          Math.floor((Number.isFinite(i.stock) && i.stock > 0 ? i.stock : MAX_LINE_QUANTITY) / i.quantity))),
        contents: basketItems.map(
          (i) => `${i.productName} × ${i.quantity} ${i.unit || 'ədəd'}`
        ),
        extras: gifts.map(
          (g) => GIFT_OPTIONS.find((gx) => gx.key === g)?.label || g
        ),
        customConfig: {
          products: basketItems.map(i => ({ productId: i.productId, variantId: i.variantId!, quantity: i.quantity })),
          theme,
          themeLabel: themeObj?.label,
          basketSize,
          basketSizeLabel: sizeObj?.label,
          deliverySpeed,
          deliverySpeedLabel: deliveryObj?.label,
          basePrice,
          giftsTotal,
          deliveryPrice,
          gifts,
        },
      });

      if (!added) { toast.error('Səbət limiti və ya stok qalığını yoxlayın'); return; }
      useBasketStore.setState({ builderDraft: null });
      fireConfetti();
      toast.success(
        `Səbətiniz hazırdır! ${basketItems.length} məhsul bir səbətdə! 🎉`,
        { duration: 2500 }
      );

      setTimeout(() => {
        router.push('/cart');
      }, 800);
    } catch {
      toast.error('Xəta baş verdi');
    } finally {
      setIsSaving(false);
    }
  }, [
    basketItems,
    addItem,
    totalPrice,
    maxProducts,
    gifts,
    theme,
    basketSize,
    deliverySpeed,
    basePrice,
    giftsTotal,
    deliveryPrice,
    variantStockById,
    router,
    fireConfetti,
    setIsSaving,
  ]);

  const handleSaveTemplate = useCallback(() => {
    if (basketItems.length === 0) return;
    const template = {
      items: basketItems,
      basketSize,
      theme,
      gifts,
      deliverySpeed,
    };
    saveBuilderTemplate(template);
    setSavedTemplate({ ...template, savedAt: new Date().toISOString() });
    fireConfetti();
    toast.success('Şablon yadda saxlanıldı!', { icon: '💾', duration: 2000 });
  }, [basketItems, basketSize, theme, gifts, deliverySpeed, fireConfetti, setSavedTemplate]);

  const handleLoadTemplate = useCallback((template: BuilderTemplate) => {
    setBasketItems(template.items.map((item) => ({
      ...item,
      image: resolveImageUrl(item.image, '/placeholder.jpg'),
    })));
    // Şablon dəyərlərini cari seçimlarla yoxla — köhnə/bozulmuş açarlar crash verməsin
    const sizeOpt = BASKET_SIZE_OPTIONS.find((o) => o.key === template.basketSize);
    setBasketSize(sizeOpt?.key ?? 'medium');
    setMaxProducts(sizeOpt?.maxProducts ?? CUSTOM_SIZES.medium.maxProducts);
    setBasePrice(sizeOpt?.basePrice ?? CUSTOM_SIZES.medium.basePrice);
    setTheme(BASKET_THEMES.some((t) => t.key === template.theme) ? template.theme : 'classic');
    const knownGifts = new Set<string>(GIFT_OPTIONS.map((g) => g.key));
    setGifts(template.gifts.filter((g) => knownGifts.has(g)));
    setDeliverySpeed(DELIVERY_SPEED_OPTIONS.some((d) => d.key === template.deliverySpeed) ? template.deliverySpeed : 'standard');
    fireConfetti();
    toast.success(`Şablon yükləndi: ${template.items.length} məhsul`, { icon: '💾' });
  }, [fireConfetti, setBasketItems, setBasketSize, setMaxProducts, setBasePrice, setTheme, setGifts, setDeliverySpeed]);

  const handleClearTemplate = useCallback(() => {
    clearBuilderTemplate();
    setSavedTemplate(null);
    toast.success('Şablon silindi', { icon: '🗑️', duration: 1500 });
  }, [setSavedTemplate]);

  const steps = [
    { key: 1, label: 'Məhsul Seç', icon: Package },
    { key: 2, label: 'Səbəti Formalaşdır', icon: Boxes },
    { key: 3, label: 'Tamamla', icon: CheckCircle2 },
  ];
  const currentStep = basketItems.length === 0 ? 1 : basketItems.length < 5 ? 2 : 3;

  return (
    <div
      className="min-h-screen bg-[#FAF7F2] text-slate-900 pb-20 relative overflow-x-hidden selection:bg-emerald-800 selection:text-white"
      style={{ backgroundImage: `url("${JUTE_FABRIC_SVG}")` }}
    >
      <ConfettiCanvas pieces={pieces} />

      <div className="hidden lg:block">
        <FloatingVillageElement icon={Mountain} delay={0} x="3%" y="15%" />
        <FloatingVillageElement icon={Trees} delay={2} x="94%" y="25%" />
        <FloatingVillageElement icon={Leaf} delay={1} x="88%" y="70%" />
        <FloatingVillageElement icon={Droplets} delay={3} x="5%" y="78%" />
      </div>

      <BuilderHero
        itemCount={basketItems.length}
        totalPrice={totalPrice}
        maxProducts={maxProducts}
      />
      <BasketIdeasCatalog variant="builder" />

      <ProgressSteps currentStep={currentStep} steps={steps} />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div
              className="bg-[#FAF7F2] rounded-3xl p-5 sm:p-6 border-2 border-[#D4C3A3] shadow-sm"
              style={{ backgroundImage: `url("${WICKER_PATTERN_SVG}")` }}
            >
              <BasketSizeSelector selectedSize={basketSize} onSelect={handleSelectSize} />
            </div>

            <div className="bg-store-surface rounded-3xl p-5 sm:p-6 border-2 border-[#D4C3A3] shadow-sm">
              <ThemeSelector selectedTheme={theme} onSelect={setTheme} />
            </div>

            <div className="bg-store-surface rounded-3xl p-5 sm:p-6 border-2 border-[#D4C3A3] shadow-sm">
              <GiftSelector selectedGifts={gifts} onToggle={handleToggleGift} />
            </div>

            <div className="bg-store-surface rounded-3xl p-5 sm:p-6 border-2 border-[#D4C3A3] shadow-sm">
              <DeliverySpeedSelector
                selectedSpeed={deliverySpeed}
                onSelect={setDeliverySpeed}
              />
            </div>

            <div className="bg-[#FAF7F2] rounded-3xl p-5 sm:p-6 border-2 border-[#D4C3A3] shadow-sm">
              <RegionCollection base="/baskets/build" active={regionId} onSelect={id => {
                const url = new URL(window.location.href);
                url.searchParams.set('region', id);
                replaceBrowserSearch(url);
              }} />
              {regionId && <button type="button" className="mb-3 underline" onClick={() => {
                const url = new URL(window.location.href);
                url.searchParams.delete('region');
                replaceBrowserSearch(url);
              }}>Bütün bölgələr</button>}
              <ProductFilterPanel
                search={searchTerm}
                onSearchChange={setSearchTerm}
                selectedCategory={selectedCategory}
                onCategoryChange={setSelectedCategory}
                categories={categories}
                sortBy={sortBy}
                onSortChange={setSortBy}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                totalCount={filteredProducts.length}
                selectedCount={basketItems.length}
              />
            </div>

            <AutoFillCard onAutoFill={handleAutoFill} disabled={basketItems.length >= maxProducts || filteredProducts.length === 0 || catalogIncomplete} />

            {savedTemplate && basketItems.length === 0 && !builderDraft && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-3 rounded-3xl border-2 border-dashed border-emerald-300 bg-emerald-50/70 px-4 py-3"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
                  <Save className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black text-store-ink">
                    Saxlanmış layihəniz var — {savedTemplate.items.length} məhsul
                  </p>
                  <p className="text-[10px] font-bold text-emerald-800/70">
                    {new Date(savedTemplate.savedAt).toLocaleDateString('az-AZ', { day: 'numeric', month: 'long' })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleLoadTemplate(savedTemplate)}
                  className="shrink-0 rounded-full bg-emerald-800 px-4 py-2 text-[11px] font-black uppercase tracking-wider text-white transition hover:bg-emerald-900"
                >
                  Yüklə
                </button>
                <button
                  type="button"
                  onClick={handleClearTemplate}
                  aria-label="Şablonu sil"
                  className="shrink-0 rounded-full p-2 text-emerald-700/60 transition hover:bg-emerald-100 hover:text-emerald-900"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </motion.div>
            )}

            <BaseBasketPreview
              draft={builderDraft}
              onClear={() => useBasketStore.setState({ builderDraft: null })}
            />

            <section id="basket-products" aria-labelledby="basket-products-title" className="scroll-mt-24">
              <div className="flex items-center justify-between mb-3">
                <h3 id="basket-products-title" className="text-sm font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                  <Package className="w-4 h-4 text-emerald-700" />
                  Kənd Məhsulları ({filteredProducts.length})
                </h3>
                {basketItems.length > 0 && (
                  <span className="text-[10px] font-black text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full border border-store-line">
                    Səbətdə: {basketItems.length}/{maxProducts}
                  </span>
                )}
              </div>

              {catalog.isError && allProducts.length > 0 && (
                <div role="status" className="mb-3 flex flex-wrap items-center gap-x-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                  Kataloqun hamısı yüklənmədi.
                  <button type="button" className="min-h-11 font-bold underline" onClick={() => void catalog.refetch()}>Yenidən yoxla</button>
                </div>
              )}
              {catalog.isFetching && catalogIncomplete && filteredProducts.length > 0 && (
                <p role="status" className="mb-3 text-xs font-medium text-emerald-900">Qalan məhsullar yüklənir…</p>
              )}
              {catalog.isFetching && (!allProducts.length || catalogIncomplete && !filteredProducts.length) ? (
                <p role="status" className="rounded-3xl bg-store-surface p-6 text-sm">Məhsullar yüklənir…</p>
              ) : catalog.isError && !allProducts.length ? (
                <div role="status" className="rounded-3xl bg-store-surface p-6 text-sm">
                  Məhsullar yüklənmədi. <button type="button" className="min-h-11 font-bold text-emerald-900 underline" onClick={() => void catalog.refetch()}>Yenidən cəhd et</button>
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="p-12 rounded-3xl border-2 border-dashed border-[#D4C3A3] bg-store-surface text-center space-y-3">
                  <Search className="w-12 h-12 text-slate-300 mx-auto" />
                  <p className="text-sm font-black text-slate-700">
                    Heç bir məhsul tapılmadı
                  </p>
                  <p className="text-xs text-slate-500">
                    Axtarış sözünü dəyişdirin və ya kateqoriyanı təmizləyin
                  </p>
                </div>
              ) : (
                <div
                  className={
                    viewMode === 'grid'
                      ? 'grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4'
                      : 'grid grid-cols-1 gap-2.5'
                  }
                >
                  {filteredProducts.slice(0, visibleProductCount).map(p => (
                    <ProductSelectCard
                      key={p.id}
                      product={p}
                      onAdd={handleAddProduct}
                      isInBasket={selectedProductIds.has(p.id)}
                      alreadyCount={itemCountsByProduct.get(p.id) || 0}
                      disabled={basketItems.length >= maxProducts && !selectedProductIds.has(p.id)}
                    />
                  ))}
                </div>
              )}
              {visibleProductCount < filteredProducts.length && (
                <button type="button" onClick={() => setProductWindow({ key: filterKey, count: visibleProductCount + BUILDER_PRODUCT_BATCH })} className="mt-5 min-h-11 w-full rounded-full border border-[#c6b78f] bg-store-surface px-5 py-2 text-sm font-bold text-[#183629] hover:bg-[#f4ecdb]">
                  Daha çox məhsul göstər ({Math.min(visibleProductCount, filteredProducts.length)} / {filteredProducts.length})
                </button>
              )}
            </section>
          </div>

          <div className="lg:col-span-1">
            <LiveBasketPreview
              items={basketItems}
              basketSize={basketSize}
              theme={theme}
              gifts={gifts}
              deliverySpeed={deliverySpeed}
              subtotal={subtotal}
              basePrice={basePrice}
              giftsTotal={giftsTotal}
              deliveryPrice={deliveryPrice}
              deliveryEstimate={deliveryEstimate}
              totalPrice={totalPrice}
              onUpdateQty={handleUpdateQty}
              onRemove={handleRemove}
              onClearAll={handleClearAll}
              onCheckout={handleCheckout}
              maxProducts={maxProducts}
              isSaving={isSaving}
              onSave={handleSaveTemplate}
            />

            <div className="mt-4 bg-amber-50 rounded-3xl border-2 border-amber-200 p-4 space-y-2">
              <div className="flex items-center gap-2 text-amber-900">
                <Lightbulb className="w-4 h-4" />
                <h4 className="text-xs font-black uppercase tracking-wider">Bilik Bazası</h4>
              </div>
              <ul className="space-y-1.5 text-[11px] text-amber-900/80 font-medium">
                <li className="flex items-start gap-1.5">
                  <Check className="w-3 h-3 text-emerald-700 shrink-0 mt-0.5 stroke-[3]" />
                  <span>50₼+ sifarişlərə standart çatdırılma pulsuzdur</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <Check className="w-3 h-3 text-emerald-700 shrink-0 mt-0.5 stroke-[3]" />
                  <span>Hər məhsulun üzərinə toxunaraq variant seçə bilərsiniz</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <Check className="w-3 h-3 text-emerald-700 shrink-0 mt-0.5 stroke-[3]" />
                  <span>Hədiyyə əlavələri ilə səbətinizi unikal edin</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <Check className="w-3 h-3 text-emerald-700 shrink-0 mt-0.5 stroke-[3]" />
                  <span>Şablon kimi saxlayın, sonra yenidən istifadə edin</span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {basketItems.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-8 bg-gradient-to-br from-emerald-900 via-emerald-800 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-2xl border-4 border-[#7A5932]"
            style={{ backgroundImage: `url("${WICKER_PATTERN_SVG}")` }}
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-xl sm:text-2xl font-black">Səbətiniz Hazırdır!</h3>
                <p className="text-store-on-dark text-xs sm:text-sm font-medium mt-1">
                  {basketItems.length} məhsul • {gifts.length} hədiyyə • {totalPrice.toFixed(2)}₼
                </p>
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-black text-xs uppercase tracking-wider transition flex items-center gap-2 border border-white/20"
                >
                  <RotateCcw className="w-4 h-4" /> Təmizlə
                </button>
                <button
                  type="button"
                  onClick={handleCheckout}
                  disabled={isSaving}
                  className="px-6 py-3 storefront-accent-button font-black text-xs uppercase tracking-wider flex items-center gap-2 disabled:opacity-50"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Saxlanılır...
                    </>
                  ) : (
                    <>
                      <ShoppingCart className="w-4 h-4" /> Səbətə Əlavə Et
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {basketItems.length === 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mt-10 text-center py-12 rounded-3xl border-2 border-dashed border-[#D4C3A3] bg-white/50"
          >
            <motion.div
              animate={{ y: [0, -8, 0], rotate: [0, 5, -5, 0] }}
              transition={{ duration: 3, repeat: Infinity }}
              className="inline-block"
            >
              <Box className="w-16 h-16 text-emerald-700 mx-auto mb-3" />
            </motion.div>
            <h3 className="text-lg font-black text-slate-900">Səbətiniz Hələ Boşdur</h3>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Yuxarıdan kənd nemətlərini seçərək başlayın
            </p>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 500, behavior: 'smooth' })}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-emerald-800 hover:bg-emerald-900 text-white font-black text-xs uppercase tracking-wider transition shadow-lg"
            >
              Məhsullara Bax <ArrowRight className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </div>

      {/* Mobil yapışqan yekun paneli */}
      <AnimatePresence>
        {basketItems.length > 0 && (
          <motion.div
            initial={{ y: 120, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 120, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            className="lg:hidden fixed bottom-0 inset-x-0 z-40 px-4 pb-4 pt-2 bg-gradient-to-t from-[#FAF7F2] via-[#FAF7F2]/95 to-transparent"
          >
            <div className="flex items-center gap-3 bg-store-dark text-white rounded-3xl p-3 shadow-2xl shadow-emerald-950/30 border-2 border-store-on-dark/25">
              <div className="relative shrink-0">
                <div className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center">
                  <ShoppingCart className="w-5 h-5 text-amber-300" />
                </div>
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black flex items-center justify-center">
                  {basketItems.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(true)}
                aria-label="Səbəti detalları aç"
                className="flex-1 min-w-0 text-left active:scale-[0.98] transition"
              >
                <p className="text-[10px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                  Səbətiniz <ChevronUp className="w-3 h-3" />
                </p>
                <motion.p
                  key={totalPrice.toFixed(2)}
                  initial={{ scale: 1.15, color: '#FCD34D' }}
                  animate={{ scale: 1, color: '#FFFFFF' }}
                  className="text-base font-black leading-tight"
                >
                  {totalPrice.toFixed(2)} ₼
                </motion.p>
              </button>
              <button
                type="button"
                onClick={handleCheckout}
                disabled={isSaving}
                className="shrink-0 px-5 py-3 storefront-accent-button font-black text-xs uppercase tracking-wider disabled:opacity-50"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Səbətə Əlavə Et'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <MobileBasketSheet
        open={mobileSheetOpen}
        onClose={() => setMobileSheetOpen(false)}
        items={basketItems}
        onUpdateQty={handleUpdateQty}
        onRemove={handleRemove}
        onClearAll={handleClearAll}
        subtotal={subtotal}
        totalPrice={totalPrice}
        onCheckout={handleCheckout}
        isSaving={isSaving}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-12">
        <div className="flex items-center justify-between bg-store-surface rounded-2xl border border-[#D4C3A3] p-3">
          <Link
            href="/baskets"
            className="flex items-center gap-1.5 text-xs font-black text-slate-700 hover:text-emerald-800 transition"
          >
            <ArrowLeft className="w-4 h-4" /> Kataloqa Qayıt
          </Link>
          <Link
            href="/cart"
            className="flex items-center gap-1.5 text-xs font-black text-emerald-800 hover:text-emerald-900 transition"
          >
            Səbətə Keç <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}