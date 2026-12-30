"use client";

import { showCartAddition } from '@/lib/commerce/cart-feedback';
import { productOffer, remainingPackQuantity } from '@/lib/commerce/product-offer';
import { variantLabels } from "@/lib/commerce/variant-labels";
import { Product } from "@/types/products";
import Image from "@/components/StorefrontImage";
import { categoryPhoto } from '@/lib/storefront/category-photo';
import Link from "next/link";
import { useVariantSelection } from '@/hooks/useVariantSelection';
import { useReducer, useCallback, useMemo, useEffect, useState, memo, useRef } from "react";
import { Eye, Plus, Check, Leaf, MapPin, Star, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { stockQuantityLabel } from '@/lib/commerce/stock-measure';
import { useCardMotion } from '@/hooks/useCardMotion';
import { StockBadge } from "@/components/ui/molecules/StockBadge";
import { FlashDealCountdown } from "@/components/storefront/FlashDealCountdown";
import { useApp } from "@/lib/store";
import { avgRating } from "@/lib/calc";
import { getAllImageUrls, getFirstImageUrl, formatCurrency } from "@/utils/product";
import dynamic from "next/dynamic";
import "./rustic-product-card.css";

const QuickViewModal = dynamic(
  () => import("./QuickViewModal").then(m => m.QuickViewModal),
  { ssr: false },
);

interface ProductCardProps {
  product: Product;
  currency?: string;
  addToCart?: (id: string, variantId?: string, qty?: number, snapshot?: Product) => number | void;
  layout?: "grid" | "list";
  priority?: boolean;
  index?: number;
  imageOverlay?: React.ReactNode;
}

// ── Expert Rendering: Atomik State Maşını (imkansız state yoxdur) ──
type CartPhase = 'idle' | 'adding' | 'added';

interface CardState {
  qty: number;
  cartPhase: CartPhase;
  addedCount: number;
  loadedImgUrl: string | null;
  quickViewOpen: boolean;
}

type CardAction =
  | { type: 'RESET_QTY' }
  | { type: 'SET_QTY'; delta: number; max: number }
  | { type: 'ADD_START' }
  | { type: 'ADD_DONE'; added: number }
  | { type: 'ADD_RESET' }
  | { type: 'IMG_LOADED'; url: string }
  | { type: 'QUICK_VIEW'; open: boolean };

const initialState: CardState = {
  qty: 1,
  cartPhase: 'idle',
  addedCount: 0,
  loadedImgUrl: null,
  quickViewOpen: false,
};

function cardReducer(state: CardState, action: CardAction): CardState {
  switch (action.type) {
    case 'RESET_QTY':
      return state.qty === 1 ? state : { ...state, qty: 1 };
    case 'SET_QTY': {
      const next = Math.max(1, Math.min(action.max, Math.min(state.qty, action.max) + action.delta));
      return next === state.qty ? state : { ...state, qty: next };
    }
    case 'ADD_START':
      return state.cartPhase === 'adding' ? state : { ...state, cartPhase: 'adding' };
    case 'ADD_DONE':
      return {
        ...state,
        cartPhase: action.added > 0 ? 'added' : 'idle',
        addedCount: Math.max(0, action.added),
      };
    case 'ADD_RESET':
      return state.cartPhase === 'idle' ? state : { ...state, cartPhase: 'idle' };
    case 'IMG_LOADED':
      return state.loadedImgUrl === action.url ? state : { ...state, loadedImgUrl: action.url };
    case 'QUICK_VIEW':
      return state.quickViewOpen === action.open ? state : { ...state, quickViewOpen: action.open };
    default:
      return state;
  }
}

const VariantStrip = memo(function VariantStrip({
  product,
  selectedIdx,
  onSelect,
  currency,
  showStockQuantity,
}: {
  product: Product;
  selectedIdx: number;
  showStockQuantity: boolean;
  onSelect: (index: number) => void;
  currency: string;
}) {
  const computed = useMemo(() => {
    const variants = product.variants ?? [];
    if (!variants.length) return [];
    const names = variantLabels(variants);
    return variants.map((variant, i) => {
      const offer = productOffer(product, variant.id);
      return {
        id: variant.id,
        label: names[i],
        price: offer.price,
        stock: offer.stock,
        available: offer.available,
        stockLabel: stockQuantityLabel(offer.stock, { ...variant, unit: variant.unit || product.unit }),
      };
    });
  }, [product]);

  if (computed.length === 0) return null;

  // Wrap layout: variant-lar mobil-də 3 sütunlu tor kimi görünür,
  // üfüqi scroll zolağı əvəzinə hamısı eyni anda görünür.
  return (
    <div className="rpc-variant-grid">
      {computed.map((v, i) => {
        const isSelected = i === selectedIdx;
        const isOut = !v.available;
        return (
          <button
            key={v.id || i}
            type="button"
            aria-pressed={isSelected}
            aria-disabled={isOut}
            disabled={isOut && !isSelected}
            aria-label={`${v.label}, ${v.price.toFixed(2)} ₼${showStockQuantity ? `, stok ${v.stockLabel}` : ""}${isOut ? ", tükənib" : ""}`}
            onClick={() => {
              if (!isOut) onSelect(i);
            }}
            className={`min-h-9 min-w-0 flex-1 basis-[30%] snap-start rounded-lg px-1.5 py-1 text-left transition-colors sm:min-h-8 sm:basis-[26%] sm:px-2 ${
              isOut
                ? "cursor-not-allowed border border-stone-200 bg-stone-100/70 opacity-45"
                : isSelected
                  ? "border border-[#0e2419] bg-[#0e2419] text-[#f9f7f2]"
                  : "border border-[#0e2419]/12 bg-white text-[#1a3325] hover:border-[#0e2419]/40"
            }`}
          >
            <span className="block break-words text-[11px] font-semibold leading-tight sm:text-[10.5px]">
              {v.label}
            </span>
            <span
              className={`block whitespace-nowrap text-[9px] leading-tight sm:text-[9.5px] ${
                isOut ? "line-through" : isSelected ? "text-emerald-200/90" : "text-[#4c6054]"
              }`}
            >
              {formatCurrency(v.price, currency)}
            </span>
            {showStockQuantity && (
              <span
                className={`block break-words text-[10px] font-bold leading-tight sm:text-[9px] ${
                  isSelected ? "text-emerald-200/90" : v.stock < 5 ? "text-[#a33b20]" : "text-[#8a7a5c]"
                }`}
              >
                {v.stockLabel}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
});

const Badges = memo(function Badges({
  discount,
  isOrganic,
  statusTags,
  flashStart,
  flashEnd,
}: {
  discount: number;
  isOrganic?: boolean;
  statusTags?: string[];
  flashStart?: string;
  flashEnd?: string;
}) {
  return (
    <div className="rpc-layer-badges pointer-events-none absolute left-2 top-2 z-20 flex flex-col items-start gap-1 sm:left-3 sm:top-3">
      {discount > 0 && (
        <span className="rpc-badge inline-flex items-center rounded-md bg-[#7f1d2d] px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide text-[#fff7f5] sm:px-2 sm:py-1 sm:text-[10px]">
          −{discount}%
        </span>
      )}
      {statusTags?.includes('flashDeal') && (
        <FlashDealCountdown end={flashEnd} start={flashStart} compact />
      )}
      {isOrganic && (
        <span className="rpc-badge inline-flex items-center gap-1 rounded-md bg-[#0e2419]/92 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-[#eef6f0] sm:px-2 sm:py-1 sm:text-[10px]">
          <Leaf className="size-2.5 text-emerald-300" aria-hidden="true" />
          Orqanik
        </span>
      )}
      {statusTags?.includes("newArrival") && (
        <span className="rpc-badge inline-flex items-center rounded-md bg-[#f4e4c1] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#5c3a06] sm:px-2 sm:py-1 sm:text-[10px]">
          Yeni
        </span>
      )}
      {statusTags?.includes("bestValue") && (
        <span className="rpc-badge inline-flex items-center rounded-md bg-[#f9f7f2]/95 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#0e2419] ring-1 ring-[#0e2419]/10 sm:px-2 sm:py-1 sm:text-[10px]">
          Seçilən
        </span>
      )}
    </div>
  );
});

function RusticProductCardBase({
  product,
  currency = "AZN",
  addToCart,
  layout = "grid",
  priority = false,
  index = 0,
  imageOverlay,
}: ProductCardProps) {
  const router = useRouter();
  const [state, dispatch] = useReducer(cardReducer, initialState);
  const [buyNowPhase, setBuyNowPhase] = useState<'idle' | 'adding'>('idle');
  const selection = useVariantSelection(product);
  const offer = selection.offer;
  const selectedVariantIdx = selection.selectedIndex;
  const setSelectedVariantIdx = selection.selectIndex;
  const alreadyInCart = useApp(current => (current.cart ?? []).reduce((sum, item) =>
    item.productId === product.id &&
    (item.variantId === offer.variant?.id || ((!item.variantId || item.variantId === 'default') && productOffer(product).variant?.id === offer.variant?.id))
      ? sum + item.qty : sum, 0));
  const availableToAdd = remainingPackQuantity(offer.stock, alreadyInCart);
  const maxQuantity = Math.max(1, availableToAdd);
  const quantity = Math.min(state.qty, maxQuantity);

  const imgUrl = getFirstImageUrl(product);
  const imageLoaded = state.loadedImgUrl === imgUrl;

  // Premium hover crossfade: məhsulun ikinci şəkli varsa
  // siçan üzərinə gələndə əsas shapes ilə yumşaq əvəzlənir.
  const altImgUrl = useMemo(() => {
    const urls = getAllImageUrls(product).filter(url => url && url !== imgUrl);
    return urls[0] ?? null;
  }, [product, imgUrl]);
  const [loadedAltImageUrl, setLoadedAltImageUrl] = useState<string | null>(null);
  const altImgLoaded = loadedAltImageUrl === altImgUrl && altImgUrl !== null;

  const confirmationTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (confirmationTimeout.current) clearTimeout(confirmationTimeout.current);
    };
  }, []);

  // Atomik primitiv selectorlar — digər store dəyişikliklərində sıfır re-render
  const showRating = useApp(s => s.storefrontConfig.productCardConfig?.showRating !== false);
  const showDiscountBadge = useApp(s => s.storefrontConfig.productCardConfig?.showDiscountBadge !== false);
  const showAddToCart = useApp(s => s.storefrontConfig.productCardConfig?.showAddToCartButton !== false);
  const cardStyle = useApp(s => s.storefrontConfig.productCardConfig?.cardStyle ?? 'default');
  const showStockIndicator = useApp(
    s =>
      s.storefrontConfig.productCardConfig?.showStockIndicator !== false &&
      s.storefrontConfig.stockIndicator?.enabled !== false,
  );
  const vatOnPrices = useApp(s => s.storefrontConfig.enableVatOnPrices === true);
  const vatRate = useApp(s => s.storefrontConfig.vatRate ?? 0);
  const lowStockWarnings = useApp(s => s.storefrontConfig.enableLowStockBadge !== false);
  const allowMotion = useApp(s => s.storefrontConfig.animationSpeed !== 'instant');
  const allowHoverEffects = useApp(
    s => s.storefrontConfig.enableHoverEffects !== false && s.storefrontConfig.animationSpeed !== 'instant',
  );
  const showProductDescription = useApp(s => s.storefrontConfig.showProductDescription !== false);
  const showStockQuantity = useApp(s => s.storefrontConfig.showStockQuantity !== false);
  const notifyOnAdd = useApp(s => s.storefrontConfig.showAddToCartNotification !== false);

  const {
    ref: cardRef,
    onPointerMove,
    onPointerLeave,
    onPointerDown,
    onPointerUp,
    onPointerCancel,
  } = useCardMotion(allowMotion, allowHoverEffects);

  const productRating = useMemo(
    () => (showRating ? avgRating(product as Parameters<typeof avgRating>[0]) : 0),
    [product, showRating],
  );

  const selectedVariant = offer.variant;
  const basePrice = offer.basePrice;
  const displayPrice = offer.price;

  const { discount, savedAmount } = useMemo(() => {
    if (basePrice <= 0 || displayPrice >= basePrice) return { discount: 0, savedAmount: 0 };
    return {
      discount: Math.round(((basePrice - displayPrice) / basePrice) * 100),
      savedAmount: basePrice - displayPrice,
    };
  }, [basePrice, displayPrice]);

  const slug = product.slug || product.id;
  const detailsHref = `/products/${slug}${selectedVariant ? `?variant=${encodeURIComponent(selectedVariant.id)}` : ""}`;
  const isOut = !offer.available;
  const unit = selectedVariant?.unit ?? product.unit ?? "ədəd";
  const isLowStock = !isOut && offer.stock > 0 && offer.stock < 5;
  const stockPercent = isLowStock ? Math.max(15, Math.min(100, (offer.stock / 10) * 100)) : 100;
  const isList = layout === "list";

  const contentPadding =
    cardStyle === 'compact'
      ? 'p-2.5 sm:p-3'
      : cardStyle === 'premium'
        ? 'p-3 sm:p-4'
        : 'p-2.5 sm:p-3.5';

  const selectVariant = useCallback(
    (idx: number) => {
      if (idx !== selectedVariantIdx) dispatch({ type: 'RESET_QTY' });
      setSelectedVariantIdx(idx);
    },
    [selectedVariantIdx, setSelectedVariantIdx],
  );

  const changeQuantity = useCallback(
    (delta: number) => dispatch({ type: 'SET_QTY', delta, max: maxQuantity }),
    [maxQuantity],
  );

  const handleAddToCart = useCallback(() => {
    if (isOut || availableToAdd < 1 || state.cartPhase === 'adding' || !addToCart) return;
    dispatch({ type: 'ADD_START' });
    try {
      const requested = Math.min(quantity, availableToAdd);
      const added = addToCart(product.id, selectedVariant?.id, requested, product) ?? requested;
      showCartAddition(product.name, selectedVariant?.name, added, requested, notifyOnAdd);
      if (confirmationTimeout.current) clearTimeout(confirmationTimeout.current);
      dispatch({ type: 'ADD_DONE', added });
      if (added < 1) return;
      confirmationTimeout.current = setTimeout(() => {
        if (mountedRef.current) dispatch({ type: 'ADD_RESET' });
      }, 1800);
    } catch {
      dispatch({ type: 'ADD_RESET' });
    }
  }, [isOut, state.cartPhase, addToCart, product, selectedVariant, quantity, availableToAdd, notifyOnAdd]);

  // Trendyol tərzi "İndi al": məhsulu səbətə atır və birbaşa
  // checkout modalına aparır. Qonaq üçün /cart?openCheckout=1
  // avtomatik signup-a yönləndirir (callbackUrl ilə qayıdış).
  const handleBuyNow = useCallback(() => {
    if (isOut || buyNowPhase === 'adding' || !addToCart) return;
    if (!availableToAdd && alreadyInCart > 0) { router.push('/cart?openCheckout=1'); return; }
    if (!availableToAdd) return;
    setBuyNowPhase('adding');
    try {
      const requested = Math.min(quantity, availableToAdd);
      const added = addToCart(product.id, selectedVariant?.id, requested, product) ?? requested;
      if (added > 0) {
        router.push('/cart?openCheckout=1');
      } else {
        setBuyNowPhase('idle');
      }
    } catch {
      setBuyNowPhase('idle');
    }
  }, [isOut, buyNowPhase, addToCart, product, selectedVariant, quantity, availableToAdd, router, alreadyInCart]);

  const handleOpenQuick = useCallback((e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    dispatch({ type: 'QUICK_VIEW', open: true });
  }, []);

  const handleCloseQuick = useCallback(() => dispatch({ type: 'QUICK_VIEW', open: false }), []);
  const handleImageLoad = useCallback(() => dispatch({ type: 'IMG_LOADED', url: imgUrl }), [imgUrl]);

  const addingToCart = state.cartPhase === 'adding';
  const addedToCart = state.cartPhase === 'added';

  return (
    <div className="rpc-shell" data-motion={allowMotion && allowHoverEffects}>
      {state.quickViewOpen && (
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
          canAdd={availableToAdd > 0}
          isOut={isOut}
          addingToCart={addingToCart}
          addedToCart={addedToCart}
          selectedVariantIdx={selectedVariantIdx}
          setSelectedVariantIdx={selectVariant}
          handleQtyChange={changeQuantity}
          handleAddToCart={handleAddToCart}
          handleBuyNow={handleBuyNow}
          buyNowPhase={buyNowPhase}
        />
      )}

      {/* Əlavə effekt: kartın arxasında açılan qat */}
      <span className="rpc-deck-layer" aria-hidden="true" />

      <article
        ref={cardRef}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        style={{ "--rpc-i": index % 4 } as React.CSSProperties}
        className={`rpc-card group flex h-full min-w-0 overflow-hidden rounded-[15px] sm:rounded-[19px] ${
          isList ? "flex-row items-stretch" : "flex-col"
        }`}
      >
        {/* Uzun portrait şəkil bloku */}
        <div
          className={`rpc-media shrink-0 ${
            isList ? "w-32 self-stretch sm:w-1/4" : "aspect-square w-full sm:aspect-[5/4]"
          }`}
        >
          <Link prefetch={false} href={detailsHref} className="absolute inset-0 block" aria-label={product.name}>
            {!imageLoaded && <span className="rpc-skeleton absolute inset-0" />}
            <span className="rpc-zoom">
              <Image
                src={imgUrl}
                fallback={categoryPhoto(product.category ?? {})}
                alt={product.name}
                fill
                data-loaded={imageLoaded ? "true" : "false"}
                className={`rpc-photo object-cover ${imageLoaded ? "opacity-100" : "opacity-0"}`}
                sizes={
                  isList
                    ? "(max-width: 639px) 128px, 25vw"
                    : "(max-width: 767px) 48vw, (max-width: 1023px) 33vw, 25vw"
                }
                onLoad={handleImageLoad}
                loading={priority ? "eager" : "lazy"}
                priority={priority}
              />
              {altImgUrl && (
                <Image
                  src={altImgUrl}
                  alt=""
                  aria-hidden="true"
                  fill
                  data-loaded={altImgLoaded ? "true" : "false"}
                  className="rpc-photo-alt object-cover"
                  sizes={
                    isList
                      ? "(max-width: 639px) 128px, 25vw"
                      : "(max-width: 767px) 48vw, (max-width: 1023px) 33vw, 25vw"
                  }
                  onLoad={() => setLoadedAltImageUrl(altImgUrl)}
                  loading="lazy"
                />
              )}
            </span>
          </Link>

          {/* Qalereya daxili çərçivəsi */}
          <span className="rpc-frame-inset" aria-hidden="true" />

          <Badges
            discount={showDiscountBadge ? discount : 0}
            isOrganic={product.isOrganic}
            statusTags={product.statusTags}
            flashStart={product.flashDealStart}
            flashEnd={product.flashDealEnd}
          />

          {isOut && (
            <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-[#f9f7f2]/72 backdrop-blur-[1.5px]">
              <p className="rounded-md bg-[#0e2419] px-2.5 py-1 text-[10px] font-bold tracking-wide text-[#f9f7f2]">
                Stok tükənib
              </p>
            </div>
          )}

          {!isList && (
            <>
              <div className="absolute right-2 top-2 z-30 flex flex-col items-end gap-1.5 sm:right-3 sm:top-3">
                {imageOverlay}
              </div>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`Sürətli bax · ${product.name}`}
                onClick={handleOpenQuick}
                className="rpc-quickview-desktop absolute bottom-3 right-3 z-30 inline-flex items-center gap-1 rounded-full bg-[#f9f7f2]/95 px-2.5 py-1.5 text-[10.5px] font-bold text-[#0e2419] shadow-md ring-1 ring-black/5 hover:bg-[#0e2419] hover:text-[#f9f7f2] active:scale-95"
              >
                <Eye className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Bax</span>
              </button>
            </>
          )}

          <span className="rpc-hairline" aria-hidden="true" />
        </div>

        {/* Məzmun qatı (3D translateZ) */}
        <div className={`rpc-layer-content ${contentPadding} flex min-w-0 flex-1 flex-col gap-1.5`}>
          {(product.originRegion || (showRating && productRating > 0)) && (
            <div className="flex items-center justify-between gap-2 text-[9.5px] font-semibold tracking-wide text-[#4c6054] sm:text-[10.5px]">
              <span className="inline-flex min-w-0 items-center gap-1 uppercase">
                {product.originRegion && (
                  <>
                    <MapPin className="size-2.5 shrink-0 text-[#1a402d]" aria-hidden="true" />
                    <span className="truncate">{product.originRegion}</span>
                  </>
                )}
              </span>
              {showRating && productRating > 0 && (
                <span className="inline-flex shrink-0 items-center gap-0.5 font-bold text-[#9b6b1d]">
                  <Star className="size-2.5 fill-[#d6a648] text-[#9b6b1d]" aria-hidden="true" />
                  {productRating.toFixed(1)}
                </span>
              )}
            </div>
          )}

          <Link prefetch={false} href={detailsHref} className="block">
            <h3 className="line-clamp-2 min-h-[2.45em] text-[14px] font-bold leading-[1.3] tracking-[-0.015em] text-[#0e2419] transition-colors group-hover:text-[#1a402d] sm:text-[15px]">
              {product.name}
            </h3>
          </Link>

          {showProductDescription && product.benefits?.[0] && (
            <p className="line-clamp-1 text-[10.5px] text-[#4c6054] sm:text-[11.5px]">
              {product.benefits[0]}
            </p>
          )}

          {selection.missing && (
            <p role="status" className="text-[10px] font-medium text-amber-800">
              Əvvəl seçilmiş variant mövcud deyil.
            </p>
          )}

          <VariantStrip
            product={product}
            selectedIdx={selectedVariantIdx}
            showStockQuantity
            onSelect={selectVariant}
            currency={currency}
          />

          {showStockIndicator && (
            <div className="flex flex-col gap-1 pt-0.5">
              <div className="flex items-center justify-between gap-1">
                <StockBadge
                  stock={offer.stock}
                  quantityLabel={stockQuantityLabel(offer.stock, { ...selectedVariant, unit })}
                  unit={unit}
                  warnings={lowStockWarnings}
                  showQuantity={showStockQuantity}
                />
              </div>
              {isLowStock && lowStockWarnings && (
                <div className="h-[3px] w-full overflow-hidden rounded-full bg-[#e6dfd1]" aria-hidden="true">
                  <div
                    className="rpc-urgency-fill h-full rounded-full bg-[#a33b20]"
                    style={{ width: `${stockPercent}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {vatOnPrices && vatRate > 0 && (
            <span className="text-[9px] text-stone-400">ƏDV {Math.round(vatRate * 100)}% daxildir</span>
          )}

          {alreadyInCart > 0 && <div role="status" className="rpc-cart-state"><span>Səbətinizdə {alreadyInCart} satış vahidi</span><Link href="/cart" prefetch={false}>Səbətə bax</Link>{availableToAdd === 0 && !isOut && <small>Mövcud stok tam seçilib.</small>}</div>}
          {!isOut && <p className="rpc-delivery-promise">Ünvana adi çatdırılma pulsuz</p>}
          {/* Qiymət + Səbət */}
          <div className="rpc-purchase-row mt-auto flex items-end justify-between gap-2 border-t border-[#0e2419]/10 pt-2.5">
            <div className="min-w-0">
              {discount > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="whitespace-nowrap text-[10px] leading-none text-stone-400 line-through sm:text-[11px]">
                    {formatCurrency(basePrice, currency)}
                  </span>
                  <span className="hidden rounded bg-[#f6e4e4] px-1 py-0.5 text-[9px] font-bold leading-none text-[#7f1d2d] sm:inline">
                    −{formatCurrency(savedAmount, currency)}
                  </span>
                </div>
              )}
              <span
                key={displayPrice}
                className="rpc-price block whitespace-nowrap text-[17px] font-extrabold leading-tight tracking-tight text-[#0e2419] sm:text-[19px]"
              >
                {formatCurrency(displayPrice, currency)}
              </span>
              <span className="block truncate text-[9px] font-medium uppercase tracking-wider text-stone-400 sm:text-[10px]">
                / {unit}
              </span>
            </div>

            {!showAddToCart ? null : !isOut ? (
              <div className="rpc-purchase-actions flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={addingToCart || availableToAdd < 1}
                  className={`rpc-cta-btn relative flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-2 text-[10px] font-bold disabled:opacity-60 sm:h-10 sm:min-w-[4.5rem] sm:px-3 sm:text-[11px] ${
                    addedToCart
                      ? "rpc-added bg-[#e8d5a8] text-[#0e2419]"
                      : "storefront-buy-button bg-[#0e2419] text-[#f9f7f2] hover:bg-[#1a402d]"
                  }`}
                  aria-label={addedToCart ? "Səbətə əlavə olundu" : "Səbətə əlavə et"}
                >
                  {addingToCart ? (
                    <span className="size-3.5 animate-spin rounded-full border-2 border-[#f9f7f2] border-t-transparent" />
                  ) : addedToCart ? (
                    <>
                      <Check className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">Oldu</span>
                      <span className="rpc-fly" aria-hidden="true">+{state.addedCount}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>Səbətə</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleBuyNow}
                  disabled={buyNowPhase === 'adding'}
                  className="rpc-cta-btn flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-full bg-[#c05f1e] px-2 text-[10px] font-bold text-white transition hover:bg-[#a84f16] active:scale-[0.97] disabled:opacity-60 sm:h-10 sm:min-w-[4.5rem] sm:px-3 sm:text-[11px]"
                  aria-label="İndi al — birbaşa sifariş et"
                >
                  {buyNowPhase === 'adding' ? (
                    <span className="size-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <>
                      <Zap className="size-3.5 shrink-0 fill-current" aria-hidden="true" />
                      <span>İndi al</span>
                    </>
                  )}
                </button>
                <button type="button" className="rpc-detail-action" onClick={handleOpenQuick} aria-label="Məhsul detalları"><Eye size={15} aria-hidden="true" /> Detal</button>
              </div>
            ) : (
              <div className="rpc-purchase-actions"><span className="text-sm font-semibold text-stone-600">Stok tükənib</span><button type="button" className="rpc-detail-action" onClick={handleOpenQuick}><Eye size={15} /> Detal</button></div>
            )}
          </div>

          {isList && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`Sürətli bax · ${product.name}`}
                onClick={handleOpenQuick}
                className="flex min-h-9 items-center gap-1.5 text-xs font-bold text-[#0e2419]"
              >
                <Eye className="size-4" aria-hidden="true" /> Sürətli bax
              </button>
              {imageOverlay}
            </div>
          )}
        </div>
      </article>
    </div>
  );
}

// Xüsusi memo müqayisəçisi: parent re-render olanda kartı lazımsız yeniləmir
export const RusticProductCard = memo(RusticProductCardBase, (prev, next) => {
  return (
    prev.product.id === next.product.id &&
    prev.product === next.product &&
    prev.currency === next.currency &&
    prev.layout === next.layout &&
    prev.priority === next.priority &&
    prev.index === next.index &&
    prev.addToCart === next.addToCart &&
    prev.imageOverlay === next.imageOverlay
  );
});