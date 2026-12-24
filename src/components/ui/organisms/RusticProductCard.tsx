// src/components/ui/organisms/RusticProductCard.tsx
"use client";

import { showCartAddition } from '@/lib/commerce/cart-feedback';
import { productOffer, remainingPackQuantity } from '@/lib/commerce/product-offer';
import { variantLabels } from "@/lib/commerce/variant-labels";
import { Product } from "@/types/products";
import {
  motion,
  useMotionValue,
  useMotionTemplate,
  useTransform,
  useSpring,
} from "@/lib/motion";
import Image from "@/components/StorefrontImage";
import { categoryPhoto } from '@/lib/storefront/category-photo';
import Link from "next/link";
import { useVariantSelection } from '@/hooks/useVariantSelection';
import { useState, useCallback, useMemo, useEffect, memo, useRef } from "react";
import {
  Eye,
  ShoppingCart,
  Leaf,
  CheckCircle2,
  MapPin,
  Star,
} from "lucide-react";
import { StockBadge } from "@/components/ui/molecules/StockBadge";
import { useApp } from "@/lib/store";
import { avgRating } from "@/lib/calc";
import {
  getFirstImageUrl,
  formatCurrency,
} from "@/utils/product";
import dynamic from "next/dynamic";
import "./rustic-product-card.css";

// Modal yalnız quick-view açıldıqda yüklənir — initial bundle-dan kənar
const QuickViewModal = dynamic(() => import("./QuickViewModal").then(m => m.QuickViewModal), { ssr: false });

// ─── Types ────────────────────────────────────────────────────────
interface ProductCardProps {
  product: Product;
  currency?: string;
  addToCart?: (id: string, variantId?: string, qty?: number, snapshot?: Product) => number | void;
  layout?: "grid" | "list";
  priority?: boolean;
  /** Grid-dəki sırası — mobil giriş animasiyasını stagger etmək üçün (0-based) */
  index?: number;
  /** Şəkil üzərində əlavə UI (məs. wishlist ürəyi, status nişanı) — sağ-alt küncə yerləşir */
  imageOverlay?: React.ReactNode;
}

const VariantStrip = memo(function VariantStrip({ product, selectedIdx, onSelect, currency, showStockQuantity }: {
  product: Product;
  selectedIdx: number;
  showStockQuantity: boolean;
  onSelect: (index: number) => void;
  currency: string;
}) {
  const variants = product.variants ?? [];
  const names = variantLabels(variants);
  const computedVariants = variants.map((variant, index) => {
    const offer = productOffer(product, variant.id);
    return { id: variant.id, label: names[index], price: offer.price, discount: offer.discountPercent, stock: offer.stock };
  });

  if (variants.length <= 1) return null;

  return (
    <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-hide">
      {computedVariants.map((v, i) => {
        const isSelected = i === selectedIdx;
        const isOut = v.stock <= 0;
        return (
          <button
            key={v.id || i}
            type="button"
            aria-pressed={isSelected}
            aria-disabled={isOut}
            data-selected={isSelected}
            data-out={isOut || undefined}
            title={isOut ? `${v.label} — tükənib` : undefined}
            aria-label={`${v.label}, ${v.price.toFixed(2)} ₼${showStockQuantity ? `, stok ${v.stock}` : ""}${isOut ? ", tükənib" : ""}`}
            disabled={isOut && !isSelected}
            onClick={() => { if (!isOut) onSelect(i); }}
            className={`rpc-variant shrink-0 flex items-center gap-1.5 px-2.5 py-2 rounded-xl border-2 transition-all min-w-0 min-h-11 ${
              isOut
                ? "border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed"
                : isSelected
                  ? "border-emerald-600 bg-emerald-50 shadow-sm"
                  : "border-slate-200 bg-white hover:border-emerald-300"
            }`}
          >
            <span
              className={`rpc-check grid place-items-center w-4 h-4 rounded-full border-2 shrink-0 transition-colors ${
                isSelected ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 text-transparent"
              }`}
              aria-hidden="true"
            >
              <CheckCircle2 className="w-3 h-3" />
            </span>
            <div className="text-left min-w-0">
              <p
                className={`text-[11px] font-bold leading-tight truncate max-w-[90px] ${
                  isSelected ? "text-emerald-800" : "text-slate-800"
                }`}
              >
                {v.label}
              </p>
              <p className={`text-[10px] whitespace-nowrap ${isOut ? "text-slate-400 line-through" : "text-slate-500"}`}>
                {formatCurrency(v.price, currency)}
                {v.discount > 0 && !isOut && (
                  <span className="ml-1 text-red-500 font-bold">
                    -{v.discount}%
                  </span>
                )}
                {isOut && <span className="ml-1 text-slate-400 font-semibold no-underline">Tükənib</span>}
              </p>
              {showStockQuantity && !isOut && v.stock <= 10 && (
                <p className="text-[9px] font-bold text-amber-600 leading-tight">Son {v.stock} ədəd</p>
              )}
            </div>
            {v.stock <= 0 ? (
              <span className="w-2 h-2 rounded-full bg-slate-300 shrink-0" />
            ) : v.stock <= 5 ? (
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
              </span>
            ) : (
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            )}
          </button>
        );
      })}
    </div>
  );
});

// ─── DiscountBadge ────────────────────────────────────────────────
const DiscountBadge = memo(function DiscountBadge({ discount }: { discount: number }) {
  if (discount <= 0) return null;
  return (
    <div className="rpc-pop rpc-badge absolute top-2 left-2 sm:top-3 sm:left-3 z-20">
      <div className="relative flex items-center justify-center w-9 h-9 sm:w-12 sm:h-12">
        <div className="absolute inset-0 bg-red-500 rounded-full" />
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 10, ease: "linear" }}
          className="rpc-badge-ring absolute inset-0 border-2 border-dashed border-red-300/60 rounded-full"
        />
        <span className="relative text-white text-[10px] sm:text-xs font-black">
          -{discount}%
        </span>
      </div>
    </div>
  );
});

// ─── StatusBadges ────────────────────────────────────────────────
const StatusBadges = memo(function StatusBadges({
  isOrganic,
  statusTags,
}: {
  isOrganic?: boolean;
  statusTags?: string[];
}) {
  const items = [
    isOrganic && {
      icon: <Leaf className="w-2.5 h-2.5" />,
      text: "Organik",
      cls: "bg-emerald-600/90",
    },
    statusTags?.includes("newArrival") && {
      text: "✨ Yeni",
      cls: "bg-amber-500/90",
    },
    statusTags?.includes("bestValue") && {
      text: "🔥 Trending",
      cls: "bg-purple-600/90",
    },
  ].filter(Boolean) as Array<{ icon?: React.JSX.Element; text: string; cls: string }>;

  if (items.length === 0) return null;

  return (
    <div className="rpc-badge absolute top-2 right-2 sm:top-3 sm:right-3 z-20 flex flex-col gap-1 items-end">
      {items.map((it, i) => (
        <span
          key={i}
          className={`flex items-center gap-1 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full ${it.cls} backdrop-blur-sm text-white text-[9px] sm:text-[10px] font-bold shadow-lg`}
        >
          {it.icon}
          {it.text}
        </span>
      ))}
    </div>
  );
});

// ═══════════════════════════════════════════════════════════════════
// 🔥 ƏSAS KART
// ═══════════════════════════════════════════════════════════════════
export const RusticProductCard = memo(function RusticProductCard({
  product,
  currency = "AZN",
  addToCart,
  layout = "grid",
  priority = false,
  index = 0,
  imageOverlay,
}: ProductCardProps) {
  // ═══════════════════════════════════════════════════════════════
  // 🔧 FIX #3: selectedVariantIdx KART-SCOPED state (bug həlli)
  // ═══════════════════════════════════════════════════════════════
  const selection = useVariantSelection(product);
  const offer = selection.offer;
  const selectedVariantIdx = selection.selectedIndex;
  const setSelectedVariantIdx = selection.selectIndex;
  const [qty, setQty] = useState(1);
  const maxQuantity = Math.max(1, remainingPackQuantity(offer.stock));
  const quantity = Math.min(qty, maxQuantity);
  const selectVariant = useCallback((index: number) => {
    if (index !== selectedVariantIdx) setQty(1);
    setSelectedVariantIdx(index);
  }, [selectedVariantIdx, setSelectedVariantIdx]);
  const changeQuantity = (delta: number) =>
    setQty(value => Math.max(1, Math.min(maxQuantity, Math.min(value, maxQuantity) + delta)));
  const [addingToCart, setAddingToCart] = useState(false);
  const [addedToCart, setAddedToCart] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [quickViewOpen, setQuickViewOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const hoverTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmationTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    if (confirmationTimeout.current) clearTimeout(confirmationTimeout.current);
  }, []);

  // ─── Admin storefront ayarları (Məhsul kartı + funksiyalar) ───
  const cardCfg = useApp(state => state.storefrontConfig.productCardConfig);
  const stockIndicatorCfg = useApp(state => state.storefrontConfig.stockIndicator);
  const vatOnPrices = useApp(state => state.storefrontConfig.enableVatOnPrices === true);
  const vatRate = useApp(state => state.storefrontConfig.vatRate ?? 0);
  const lowStockWarnings = useApp(state => state.storefrontConfig.enableLowStockBadge !== false);
  const allowHoverEffects = useApp(state => state.storefrontConfig.enableHoverEffects !== false && state.storefrontConfig.animationSpeed !== 'instant');
  const showProductDescription = useApp(state => state.storefrontConfig.showProductDescription !== false);
  const showStockQuantity = useApp(state => state.storefrontConfig.showStockQuantity !== false);
  const showRating = cardCfg?.showRating !== false;
  const productRating = useMemo(() => avgRating(product as Parameters<typeof avgRating>[0]), [product]);
  const showDiscountBadge = cardCfg?.showDiscountBadge !== false;
  const showStockIndicator = cardCfg?.showStockIndicator !== false && stockIndicatorCfg?.enabled !== false;
  const showAddToCart = cardCfg?.showAddToCartButton !== false;
  const notifyOnAdd = useApp(state => state.storefrontConfig.showAddToCartNotification !== false);
  const cardStyle = cardCfg?.cardStyle ?? 'default';
  const contentPadding = cardStyle === 'compact' ? 'p-2 sm:p-2.5' : cardStyle === 'premium' ? 'p-3.5 sm:p-4' : 'p-2.5 sm:p-3.5';

  // 3D tilt (mobil üçün deaktiv ediləcək)
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useSpring(
    useTransform(mouseY, [-120, 120], [6, -6]),
    { stiffness: 150, damping: 20 }
  );
  const rotateY = useSpring(
    useTransform(mouseX, [-120, 120], [-6, 6]),
    { stiffness: 150, damping: 20 }
  );
  const glareX = useTransform(mouseX, [-120, 120], [0, 100]);
  const glareY = useTransform(mouseY, [-120, 120], [0, 100]);
  const glareOpacity = useSpring(0, { stiffness: 200, damping: 30 });
  const glare = useMotionTemplate`radial-gradient(circle at ${glareX}% ${glareY}%, rgba(255,255,255,0.35), transparent 60%)`;

  // ═══════════════════════════════════════════════════════════════
  // 🔧 FIX #4: BÜTÜN HESABLAMALAR MEMOIZED (sürət)
  // ═══════════════════════════════════════════════════════════════
  const selectedVariant = offer.variant;
  const basePrice = offer.basePrice;
  const displayPrice = offer.price;

  const discount = useMemo(() => {
    if (basePrice <= 0 || displayPrice >= basePrice) return 0;
    return Math.round(((basePrice - displayPrice) / basePrice) * 100);
  }, [basePrice, displayPrice]);

  const imgUrl = getFirstImageUrl(product);

  const slug = product.slug || product.id;
  const detailsHref = `/products/${slug}${selectedVariant ? `?variant=${encodeURIComponent(selectedVariant.id)}` : ""}`;

  const isOut = !offer.available;
  const unit = selectedVariant?.unit ?? product.unit ?? "ədəd";


  // ═══════════════════════════════════════════════════════════════
  // Handlers
  // ═══════════════════════════════════════════════════════════════
  const handleMouseMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!allowHoverEffects || e.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const rect = e.currentTarget.getBoundingClientRect();
      mouseX.set(e.clientX - rect.left - rect.width / 2);
      mouseY.set(e.clientY - rect.top - rect.height / 2);
      glareOpacity.set(0.1);
    },
    [allowHoverEffects, mouseX, mouseY, glareOpacity]
  );

  const handleMouseEnter = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (!allowHoverEffects || event.pointerType !== "mouse") return;
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    hoverTimeout.current = setTimeout(() => setHovered(true), 80);
  }, [allowHoverEffects]);

  const handleMouseLeave = useCallback(() => {
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    mouseX.set(0);
    mouseY.set(0);
    glareOpacity.set(0);
    setHovered(false);
  }, [mouseX, mouseY, glareOpacity]);

  const handleAddToCart = useCallback(() => {
    if (isOut || addingToCart || !addToCart) return;
    setAddingToCart(true);
    try {
      const requested = Math.min(quantity, offer.stock);
      const added = addToCart(product.id, selectedVariant?.id, requested, product) ?? requested;
      showCartAddition(product.name, selectedVariant?.name, added, requested, notifyOnAdd);
      if (confirmationTimeout.current) clearTimeout(confirmationTimeout.current);
      setAddedToCart(added > 0);
      if (added < 1) return;
      confirmationTimeout.current = setTimeout(() => setAddedToCart(false), 1800);
    } finally { setAddingToCart(false); }
  }, [isOut, addingToCart, addToCart, product, selectedVariant, quantity, offer.stock, notifyOnAdd]);

  const handleOpenQuick = useCallback((e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    setQuickViewOpen(true);
  }, []);

  const handleCloseQuick = useCallback(() => setQuickViewOpen(false), []);
  const handleImageLoad = useCallback(() => setImageLoaded(true), []);

  // ═══════════════════════════════════════════════════════════════
  // Şəkil bloku
  // ═══════════════════════════════════════════════════════════════
  const imageBlock = (
    <div className="relative aspect-square sm:aspect-[4/3] overflow-hidden bg-gradient-to-b from-slate-50 to-slate-100">
      {!imageLoaded && (
        <div className="rpc-skeleton absolute inset-0" />
      )}
      <motion.div
        animate={allowHoverEffects && hovered ? { scale: 1.12 } : { scale: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 22 }}
        className="absolute inset-0"
      >
        <Image
          src={imgUrl}
          fallback={categoryPhoto(product.category ?? {})}
          alt={product.name}
          fill
          className="object-cover rpc-kenburns"
          sizes={layout === "list" ? "(max-width: 639px) 112px, 25vw" : "(max-width: 639px) calc(100vw - 48px), (max-width: 1023px) 33vw, 25vw"}
          onLoad={handleImageLoad}
          loading={priority ? 'eager' : 'lazy'}
          priority={priority}
        />
      </motion.div>

      {/* dalğa — hover-da shapesin altından yüksəlir */}
      <div className="rpc-wave" aria-hidden="true">
        <svg viewBox="0 0 1200 60" preserveAspectRatio="none">
          <path d="M0,60 C150,10 300,10 450,35 C600,60 750,60 900,30 C1050,5 1150,15 1200,40 L1200,60 Z" />
          <path d="M0,60 C200,25 350,45 550,50 C750,55 950,20 1200,45 L1200,60 Z" opacity="0.55" />
        </svg>
      </div>

      {showDiscountBadge && <DiscountBadge discount={discount} />}
      {imageOverlay && (
        <div className="absolute bottom-2 right-2 z-30 flex flex-col items-end gap-1.5">
          {imageOverlay}
        </div>
      )}
      <StatusBadges
        isOrganic={product.isOrganic}
        statusTags={product.statusTags}
      />

      {product.originRegion && (
        <motion.div
          initial={false}
          animate={hovered ? { opacity: 1, y: 0 } : { opacity: 0, y: 6 }}
          className="absolute bottom-2 left-2 z-20 flex items-center gap-1 bg-black/40 backdrop-blur-md px-2 py-1 rounded-full pointer-events-none"
        >
          <MapPin className="w-2.5 h-2.5 text-white" />
          <span className="text-[9px] text-white font-semibold">
            {product.originRegion}
          </span>
        </motion.div>
      )}

      {isOut && (
        <div className="absolute inset-0 z-20 bg-white/70 backdrop-blur-sm flex items-center justify-center">
          <div className="bg-ui-surface rounded-ui px-4 py-2 shadow-lg">
            <p className="text-xs sm:text-sm font-bold text-slate-700">
              Stok yoxdur
            </p>
          </div>
        </div>
      )}
    </div>
  );

  // ═══════════════════════════════════════════════════════════════
  // Ortaq detallar
  // ═══════════════════════════════════════════════════════════════
  const productDetails = (
    <>
      <Link prefetch={false} href={detailsHref} className="block">
        <h3 className="text-xs sm:text-sm font-bold text-slate-800 line-clamp-2 leading-snug hover:text-emerald-700 transition-colors">
          {product.name}
        </h3>
      </Link>

      {showProductDescription && product.benefits?.[0] && (
        <p className="text-[10px] sm:text-[11px] text-slate-500 line-clamp-1">
          {product.benefits[0]}
        </p>
      )}

      {selection.missing && <p role="status" className="text-xs text-amber-800">Əvvəl seçilmiş variant mövcud deyil. Yenidən seçim edin.</p>}
      <VariantStrip
        product={product}
        selectedIdx={selectedVariantIdx}
        showStockQuantity={showStockQuantity}
        onSelect={selectVariant}
        currency={currency}
      />

      {showStockIndicator && <StockBadge stock={offer.stock} unit={unit} warnings={lowStockWarnings} showQuantity={showStockQuantity} />}
      {showRating && productRating > 0 && (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-500">
          <Star className="w-3 h-3 fill-current" /> {productRating.toFixed(1)}
        </span>
      )}
      {vatOnPrices && vatRate > 0 && (
        <span className="text-[9px] text-slate-400">ƏDV {Math.round(vatRate * 100)}% daxildir</span>
      )}
    </>
  );

  // ═══════════════════════════════════════════════════════════════
  // Qiymət + səbət
  // ═══════════════════════════════════════════════════════════════
  const priceAndCartRow = (
    <div className="flex items-end justify-between mt-1 gap-2">
      <div className="min-w-0">
        <div className="flex items-baseline gap-1 flex-wrap">
          <span className="text-sm sm:text-base font-black text-slate-900 tracking-tight whitespace-nowrap">
            {formatCurrency(displayPrice, currency)}
          </span>
          {discount > 0 && (
            <span className="text-[10px] sm:text-xs line-through text-slate-400 whitespace-nowrap">
              {formatCurrency(basePrice, currency)}
            </span>
          )}
        </div>
        <span className="text-[9px] sm:text-[10px] text-slate-400 uppercase tracking-wider block">
          {unit} üçün
        </span>
      </div>

      {!showAddToCart ? null : !isOut ? (
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={addingToCart}
          className={`flex items-center justify-center gap-1 px-2.5 sm:px-3 py-2 rounded-xl sm:rounded-2xl text-[10px] sm:text-xs font-bold shadow-md transition-all disabled:opacity-60 motion-safe:active:scale-95 min-w-[44px] min-h-11 shrink-0 ${
            addedToCart
              ? "bg-emerald-100 text-emerald-700"
              : "storefront-buy-button bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-600/30"
          }`}
          aria-label={addedToCart ? "Səbətə əlavə olundu" : "Səbətə əlavə et"}
        >
          {addingToCart ? (
            <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : addedToCart ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Əlavə!</span>
            </>
          ) : (
            <>
              <ShoppingCart className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Səbətə</span>
            </>
          )}
        </button>
      ) : (
        <span className="shrink-0 text-[10px] font-semibold text-slate-600">Satılıb</span>
      )}
    </div>
  );

  // ═══════════════════════════════════════════════════════════════
  // QuickView modal
  // ═══════════════════════════════════════════════════════════════
  const quickViewModal = quickViewOpen ? (
    <QuickViewModal
      onClose={handleCloseQuick}
      product={product}
      imgUrl={imgUrl}
      discount={discount}
      displayPrice={displayPrice}
      basePrice={basePrice}
      currency={currency}
      qty={quantity}
      maxQuantity={maxQuantity}
      isOut={isOut}
      addingToCart={addingToCart}
      addedToCart={addedToCart}
      selectedVariantIdx={selectedVariantIdx}
      setSelectedVariantIdx={selectVariant}
      handleQtyChange={changeQuantity}
      handleAddToCart={handleAddToCart}
    />
  ) : null;

  const quickViewButton = (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={`Sürətli bax · ${product.name}`}
      className="rpc-quickview mt-1 flex min-h-11 w-full items-center justify-center gap-1.5 border-t border-slate-100 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 active:bg-emerald-100"
      onClick={handleOpenQuick}
    >
      <Eye className="size-4" aria-hidden="true" /> Sürətli bax
    </button>
  );

  // ═══════════════════════════════════════════════════════════════
  // LIST REJİMİ
  // ═══════════════════════════════════════════════════════════════
  if (layout === "list") {
    return (
      <>
        {quickViewModal}
        <motion.article
          onPointerMove={handleMouseMove}
          onPointerEnter={handleMouseEnter}
          onPointerLeave={handleMouseLeave}
          style={{
            rotateX,
            rotateY,
            transformStyle: "preserve-3d",
            transformPerspective: 1200,
            "--rpc-i": index,
          } as React.CSSProperties}
          whileHover={allowHoverEffects ? { y: -5 } : undefined}
          whileTap={{ scale: 0.98 }}
          className="rpc-card group relative flex flex-row items-stretch rounded-ui sm:rounded-3xl bg-ui-surface border border-ui-line shadow-ui hover:shadow-2xl transition-shadow duration-500 overflow-hidden"
        >
          <div className="rpc-sheen" aria-hidden="true" />
          <div className="rpc-glow" aria-hidden="true" />
          <motion.div
            style={{
              background: glare,
              opacity: glareOpacity,
            }}
            className="absolute inset-0 z-10 pointer-events-none rounded-2xl sm:rounded-3xl"
            aria-hidden="true"
          />

          <Link
            prefetch={false}
            href={detailsHref}
            className="w-28 sm:w-1/4 relative overflow-hidden rounded-l-2xl sm:rounded-l-3xl shrink-0"
          >
            {imageBlock}
          </Link>

          <div className="flex flex-1 flex-col justify-between p-3 sm:p-4 min-w-0">
            <div className="space-y-1.5">{productDetails}</div>
            {priceAndCartRow}
            {quickViewButton}
          </div>

          <motion.div
            animate={hovered ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="rpc-accent-bar absolute bottom-0 inset-x-0 h-0.5 bg-gradient-to-r from-emerald-400 via-lime-400 to-amber-400"
          />
        </motion.article>
      </>
    );
  }

  // ═══════════════════════════════════════════════════════════════
  // GRID REJİMİ
  // ═══════════════════════════════════════════════════════════════
  return (
    <>
      {quickViewModal}
      <motion.article
        onPointerMove={handleMouseMove}
        onPointerEnter={handleMouseEnter}
        onPointerLeave={handleMouseLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: "preserve-3d",
          transformPerspective: 1200,
          "--rpc-i": index,
        } as React.CSSProperties}
        whileHover={allowHoverEffects ? { y: -5 } : undefined}
        whileTap={{ scale: 0.98 }}
        className="rpc-card group relative rounded-ui sm:rounded-3xl bg-ui-surface border border-ui-line shadow-ui hover:shadow-2xl transition-shadow duration-500 overflow-hidden flex flex-col h-full"
      >
        <div className="rpc-sheen" aria-hidden="true" />
        <div className="rpc-glow" aria-hidden="true" />
        <motion.div
          style={{
            background: glare,
            opacity: glareOpacity,
          }}
          className="absolute inset-0 z-10 pointer-events-none rounded-2xl sm:rounded-3xl"
          aria-hidden="true"
        />

        <Link prefetch={false} href={detailsHref} className="block shrink-0">
          {imageBlock}
        </Link>

        <div
          className={`${contentPadding} flex flex-col gap-1.5 flex-1`}
          style={{ transform: "translateZ(12px)" }}
        >
          {productDetails}
          <div className="mt-auto">{priceAndCartRow}</div>
          {quickViewButton}
        </div>

        <motion.div
          animate={hovered ? { opacity: 1 } : { opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="rpc-accent-bar absolute bottom-0 inset-x-0 h-0.5 bg-gradient-to-r from-emerald-400 via-lime-400 to-amber-400"
        />
      </motion.article>
    </>
  );
});
