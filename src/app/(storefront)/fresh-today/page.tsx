"use client";

/**
 * Bu Gün Gələnlər — Premium Storefront
 * Instagram Stories + Luxury E-Commerce hybrid
 * Mobile-first, gesture-friendly, cinematic animations
 */
 
import { FreshTodayStoryBar } from '@/components/ui/molecules/FreshTodayStoryBar';
import { selectFreshArrivals } from '@/lib/commerce/fresh-arrivals';
import FreshReservations from '@/components/fresh-today/FreshReservations';
import { BasketIdeasCatalog } from '@/components/ui/organisms/BasketIdeasCatalog';
import {
  useMemo, useState, useCallback, useRef, useEffect, 
} from "react";
import {
  motion, AnimatePresence
} from "@/lib/motion";
import {
  Leaf,
  ShoppingBag,
  Heart,
  Share2,
  Bell,
  X,
  Flame,
  MapPin,
  Clock,
  Star,
  Minus,
  Plus,
  Ban,
  ArrowRight,
  Check,
  Bookmark,
  BookmarkCheck,
  Zap,
  TimerOff,
  Calendar,
  ShieldCheck,
  Truck,
  Crown,
  Pause,
  Play,
} from "lucide-react";
import Image from "@/components/StorefrontImage";
import Link from "next/link";
import { useProgressiveStorefrontCatalog } from '@/hooks/useStorefrontCatalog';
import type { CatalogPagination } from '@/lib/data/catalog-client';
import type { Category } from '@/types/category';
import { useHydrated } from '@/hooks/useHydrated';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useApp } from "@/lib/store";
import { useCatalogStoreSync } from "@/hooks/useCatalogStoreSync";
import { CardProductImage } from "@/components/ui/molecules/CardProductImage";
import { categoryPhoto } from "@/lib/storefront/category-photo";
import { productOffer } from '@/lib/commerce/product-offer';
import { finalPrice, avgRating } from "@/lib/calc";
import {
  getFirstImageUrl,
  getProductBasePrice,
  formatCurrency,
} from "@/utils/product";
import type { ID, Product } from "@/types/products";
import './fresh-story.css';

/* ══════════════════════════════════════════════════════════════════
   TYPES & CONSTANTS
══════════════════════════════════════════════════════════════════ */
type ViewMode = "grid" | "feed";
type TabMode = "fresh" | "upcoming";


/* Məhsulun "təzəlik" etiketi — freshLabel varsa o, yoxdursa createdAt-dan real hesablanır */
function freshnessLabel(product: Product): string | null {
  const custom = product.freshLabel?.trim();
  if (custom) return custom;
  const t = product.createdAt ? new Date(product.createdAt).getTime() : 0;
  if (!t) return null;
  const hours = (Date.now() - t) / 3_600_000;
  if (hours < 0) return 'İndicə';
  if (hours < 24) return 'Bu gün';
  if (hours < 48) return 'Dünən';
  const days = Math.floor(hours / 24);
  return days <= 7 ? `${days} gün əvvəl` : null;
}

/* Flash endirim pəncərəsi aktivdirmi? (admin-də təyin olunan start/end vaxtlara görə) */
function flashDealActive(product: Product): boolean {
  if (!product.flashDeal) return false;
  const now = Date.now();
  if (product.flashDealStart && now < new Date(product.flashDealStart).getTime()) return false;
  if (product.flashDealEnd && now > new Date(product.flashDealEnd).getTime()) return false;
  return true;
}

const AZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const AZ_WEEKDAYS: Record<string, string> = {
  Mon: 'bazar ertəsi', Tue: 'çərşənbə axşamı', Wed: 'çərşənbə',
  Thu: 'cümə axşamı', Fri: 'cümə', Sat: 'şənbə', Sun: 'bazar',
};
const BAKU_DATE = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Baku', weekday: 'short', day: 'numeric', month: 'numeric',
});

function todayLabel(): string {
  const parts = BAKU_DATE.formatToParts();
  const day = parts.find(part => part.type === 'day')?.value;
  const month = AZ_MONTHS[Number(parts.find(part => part.type === 'month')?.value) - 1];
  const weekday = AZ_WEEKDAYS[parts.find(part => part.type === 'weekday')?.value ?? ''];
  return day && month && weekday ? `${day} ${month}, ${weekday}` : 'Bu gün';
}

/* ══════════════════════════════════════════════════════════════════
   HOOKS
══════════════════════════════════════════════════════════════════ */
/* ══════════════════════════════════════════════════════════════════
   STORY PROGRESS BAR
══════════════════════════════════════════════════════════════════ */
function StoryProgressBars({ total, current, paused, onAdvance }: {
  total: number;
  current: number;
  paused: boolean;
  onAdvance: () => void;
}) {
  return (
    <div className="flex w-full gap-1 px-3" aria-hidden="true">
      {Array.from({ length: total }).map((_, index) => (
        <div key={index} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
          {index <= current && (
            <span className={index === current ? "fresh-story-progress-active" : "block h-full bg-white"}
              style={index === current ? { animationPlayState: paused ? "paused" : "running" } : undefined}
              onAnimationEnd={index === current ? onAdvance : undefined} />
          )}
        </div>
      ))}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   FULL-SCREEN STORY VIEWER
══════════════════════════════════════════════════════════════════ */
function StoryViewer({
  products,
  startIndex,
  onClose,
  onView,
}: {
  products: Product[];
  startIndex: number;
  onClose: () => void;
  onView: (id: string) => void;
}) {
  const addToCart = useApp(state => state.addToCart);
  const setProducts = useApp(state => state.upsertProducts);
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const lastSwipe = useRef(0);
  const [current, setCurrent] = useState(startIndex);
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hidden, setHidden] = useState(() => document.hidden);
  const [cartNotice, setCartNotice] = useState<{ id: string; text: string } | null>(null);
  const product = products[current];
  const productId = product?.id;
  useEffect(() => {
    if (productId) onView(productId);
  }, [productId, onView]);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const previousOverflow = document.body.style.overflow;
    node.showModal();
    document.body.style.overflow = 'hidden';
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      node.close();
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const goNext = () => {
    if (current < products.length - 1) setCurrent(current + 1);
    else onClose();
  };
  const goPrev = () => {
    if (current > 0) setCurrent(current - 1);
  };

  if (!product) return null;

  const offer = productOffer(product);
  const { basePrice, price, discountPercent: discount, stock } = offer;
  const added = cartNotice?.id === product.id && cartNotice.text === 'Əlavə edildi!';

  const handleShare = async () => {
    const text = `🌿 *${product.name}*\n\n💰 ${formatCurrency(price)}\n\n🛒 Sifarişlər üçün WhatsApp:\nhttps://wa.me/994773676021`;
    try {
      if (navigator.share) await navigator.share({ title: product.name, text });
      else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
    } catch {}
  };

  return (
    <dialog ref={dialog} className="fresh-story-viewer" aria-label="Bu gün gələnlər hekayələri"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft') { event.preventDefault(); goPrev(); }
        if (event.key === 'ArrowRight') { event.preventDefault(); goNext(); }
      }}
      onTouchStart={event => {
        const point = event.touches[0];
        touch.current = point ? { x: point.clientX, y: point.clientY } : null;
      }}
      onTouchCancel={() => { touch.current = null; }}
      onTouchEnd={event => {
        const start = touch.current;
        const end = event.changedTouches[0];
        touch.current = null;
        if (!start || !end) return;
        const dx = end.clientX - start.x;
        const dy = end.clientY - start.y;
        if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy) * 1.25) return;
        lastSwipe.current = Date.now();
        if (dx < 0) goNext();
        else goPrev();
      }}>
        {/* Background Image */}
        <div className="absolute inset-0">
          <Image
            key={product.id}
            src={getFirstImageUrl(product)}
            alt={product.name}
            fill
            sizes="(max-width: 639px) 100vw, 450px"
            className="fresh-story-photo object-cover"
            loading="eager"
          />
          {/* Gradient overlays */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/80" />
        </div>

        {/* TOP BAR */}
        <div className="fresh-story-top absolute inset-x-0 top-0 z-20 space-y-2">
          <StoryProgressBars
            total={products.length}
            current={current}
            paused={paused || hidden}
            onAdvance={goNext}
          />
          <div className="flex items-center justify-between px-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-[#B5E935] flex items-center justify-center">
                <Leaf className="w-4 h-4 text-[#051F0A]" />
              </div>
              <div>
                <p className="text-white text-xs font-bold leading-none">Yaylaq</p>
                <p className="text-white/60 text-[10px]">Bu gün gəldi · {current + 1}/{products.length}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setPaused(value => !value)} aria-label={paused ? "Hekayəni davam etdir" : "Hekayəni dayandır"}
                className="grid size-11 place-items-center rounded-full bg-black/45 text-white">
                {paused ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
              </button>
              <button type="button" autoFocus onClick={onClose} aria-label="Hekayəni bağla"
                className="grid size-11 place-items-center rounded-full bg-black/45 text-white">
                <X size={21} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* TAP ZONES */}
        <button
          type="button" aria-label="Əvvəlki hekayə"
          onClick={() => { if (Date.now() - lastSwipe.current > 350) goPrev(); }}
          className="absolute left-0 top-20 bottom-40 z-10 w-1/3"
        />
        <button
          type="button" aria-label="Növbəti hekayə"
          onClick={() => { if (Date.now() - lastSwipe.current > 350) goNext(); }}
          className="absolute right-0 top-20 bottom-40 z-10 w-2/3"
        />

        {/* BOTTOM PRODUCT INFO */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          key={product.id}
          className="fresh-story-bottom absolute inset-x-0 bottom-0 z-20 p-4"
        >
          {/* Glassmorphism card */}
          <div className="space-y-3 rounded-3xl border border-white/20 bg-[#182a20]/95 p-4">
            {/* Tags */}
            <div className="flex items-center gap-2">
              {discount > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1">
                  <Zap className="w-2.5 h-2.5" />
                  -{discount}%
                </span>
              )}
              {stock > 0 && stock <= 5 && (
                <span className="bg-orange-500/90 text-white text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1">
                  <Flame className="w-2.5 h-2.5" />
                  Son {stock} ədəd!
                </span>
              )}
              <span className="bg-[#B5E935]/90 text-[#051F0A] text-[10px] font-bold px-2.5 py-1 rounded-full">
                {product.originRegion || "Gədəbəy"}
              </span>
            </div>

            {/* Name & Price */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-white font-black text-xl leading-tight">
                  {product.name}
                </h2>
                {product.description && (
                  <p className="text-white/60 text-xs mt-1 line-clamp-2">
                    {product.description}
                  </p>
                )}
              </div>
              <div className="text-right shrink-0">
                <p className="text-[#B5E935] font-black text-2xl leading-none">
                  {formatCurrency(price)}
                </p>
                {discount > 0 && (
                  <p className="text-white/40 text-xs line-through mt-0.5">
                    {formatCurrency(basePrice)}
                  </p>
                )}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2.5 pt-1">
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  setProducts([product]);
                  const quantity = addToCart(product.id, offer.variant?.id, 1);
                  setCartNotice({ id: product.id, text: quantity ? 'Əlavə edildi!' : 'Stok və ya səbət limiti dolub.' });
                }}
                disabled={!offer.available}
                className="flex-1 flex items-center justify-center gap-2 storefront-accent-button
                  font-black text-sm rounded-2xl py-3.5 shadow-xl active:scale-95 transition-all
                  disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {added ? (
                  <><Check className="w-4 h-4" /> Əlavə edildi!</>
                ) : stock <= 0 ? (
                  <><Ban className="w-4 h-4" /> Bitib</>
                ) : (
                  <><ShoppingBag className="w-4 h-4" /> Səbətə əlavə et</>
                )}
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={handleShare}
                className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center
                  border border-white/20 active:bg-white/25 transition-all"
              >
                <Share2 className="w-5 h-5 text-white" />
              </motion.button>
            </div>

            <p role="status" className="sr-only">{cartNotice?.id === product.id ? cartNotice.text : ""}</p>

            {/* WhatsApp quick order */}
            <a
              href={`https://wa.me/994773676021?text=${encodeURIComponent(`Salam! ${product.name} sifariş etmək istəyirəm 🌿`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 bg-[#25D366]/90 text-white
                font-bold text-xs rounded-xl py-2.5 w-full active:opacity-80 transition-all"
              onClick={(e) => e.stopPropagation()}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
              </svg>
              WhatsApp ilə sifariş ver
            </a>
          </div>
        </motion.div>
    </dialog>
  );
}

/* ══════════════════════════════════════════════════════════════════
   PRODUCT CARD — GRID MODE (compact, premium)
══════════════════════════════════════════════════════════════════ */
function GridCard({
  product,
  saved,
  onSave,
  onQuickView,
  onStory,
  onShare,
  index,
}: {
  product: Product;
  saved: boolean;
  onSave: () => void;
  onQuickView: () => void;
  onStory: () => void;
  onShare: () => void;
  index: number;
}) {
  const addToCart = useApp((s) => s.addToCart);
  const [added, setAdded] = useState(false);

  const offer = productOffer(product);
  const { basePrice, price, stock, discountPercent: discount } = offer;
  const isOut = !offer.available;
  const isLow = stock > 0 && stock <= 5;
  const rating = avgRating(product);
  const fresh = freshnessLabel(product);

  const handleAdd = () => {
    if (isOut) return;
    if (!addToCart(product.id, offer.variant?.id, 1)) return;
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <motion.div
      initial={{ y: 8 }}
      whileInView={{ y: 0 }}
      viewport={{ once: true, margin: "40px" }}
      transition={{ duration: 0.45, delay: Math.min(index * 0.05, 0.4), ease: [0.22, 1, 0.36, 1] }}
      className="card-product group bg-white rounded-2xl overflow-hidden
        shadow-[0_2px_16px_rgba(0,0,0,0.06)] hover:shadow-[0_8px_32px_rgba(0,0,0,0.12)]
        transition-shadow duration-500 border border-slate-100/80"
    >
      {/* Image — toxunuş + klaviatura ilə əlçatandır (quick view) */}
      <div
        className="card-product-media relative aspect-[3/4] overflow-hidden bg-slate-100 cursor-pointer"
        onClick={onQuickView}
        role="button"
        tabIndex={0}
        aria-label={`${product.name} — sürətli baxış`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onQuickView();
          }
        }}
      >
        <CardProductImage src={getFirstImageUrl(product)} alt={product.name}
          fallback={categoryPhoto({ name: product.name, slug: product.category?.slug })}
          sizes="(max-width: 640px) 48vw, 320px" />

        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent
          opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

        {/* Badges */}
        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1.5">
          <div className="flex items-center gap-1 bg-white/95 backdrop-blur rounded-full
            px-2 py-[3px] text-[9px] font-black text-emerald-700 shadow-sm">
            <Leaf className="w-2.5 h-2.5 text-emerald-500" />
            {fresh ? fresh.toUpperCase() : 'TƏZƏ'}
          </div>
          {discount > 0 && (
            <div className="flex items-center gap-1 bg-red-500 rounded-full
              px-2 py-[3px] text-[9px] font-black text-white shadow-sm">
              <Zap className="w-2.5 h-2.5" />
              -{discount}%
            </div>
          )}
          {flashDealActive(product) && (
            <div className="flex items-center gap-1 bg-gradient-to-r from-orange-500 to-red-500 rounded-full
              px-2 py-[3px] text-[9px] font-black text-white shadow-sm">
              <Flame className="w-2.5 h-2.5" />
              FLASH
            </div>
          )}
        </div>

        {/* Save button */}
        <motion.button
          whileTap={{ scale: 0.85 }}
          onClick={(e) => { e.stopPropagation(); onSave(); }}
          className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full shadow-md
            flex items-center justify-center transition-all duration-200
            ${saved
              ? "bg-red-500 text-white"
              : "bg-white/90 text-slate-500 hover:bg-white"
            }`}
        >
          <Heart className={`w-3.5 h-3.5 ${saved ? "fill-white" : ""}`} />
        </motion.button>

        {/* Low stock banner */}
        {isLow && (
          <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-red-500/90
            to-transparent px-3 py-2 flex items-center gap-1">
            <TimerOff className="w-3 h-3 text-white" />
            <span className="text-[10px] font-black text-white">Son {stock} ədəd!</span>
          </div>
        )}
        {isOut && (
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px]
            flex items-center justify-center">
            <span className="bg-black/70 text-white text-[11px] font-black
              px-3 py-1.5 rounded-full">Tükənib</span>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="space-y-2 p-3">
        <button type="button" onClick={onStory} aria-haspopup="dialog" aria-label={`${product.name} hekayəsini aç`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#edf2df] px-3 text-xs font-bold text-[#20392c] motion-safe:transition-transform motion-safe:active:scale-95">
          <Play size={14} fill="currentColor" aria-hidden="true" /> Hekayə
        </button>
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50
            px-2 py-0.5 rounded-full">
            {product.originRegion || "Gədəbəy"}
          </span>
          {rating > 0 && (
            <div className="flex items-center gap-0.5" aria-label={`Reytinq ${rating.toFixed(1)} / 5`}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className={`w-2.5 h-2.5 ${s <= Math.round(rating) ? "fill-amber-400 text-amber-400" : "text-slate-200"}`}
                />
              ))}
              <span className="ml-0.5 text-[9px] font-bold text-slate-500">{rating.toFixed(1)}</span>
            </div>
          )}
        </div>

        <h3 className="text-sm font-black text-slate-900 line-clamp-2 leading-tight">
          {product.name}
        </h3>

        <div className="flex items-baseline gap-1.5">
          <span className="text-base font-black text-[#051F0A]">
            {formatCurrency(price)}
          </span>
          {discount > 0 && (
            <span className="text-[11px] text-slate-400 line-through">
              {formatCurrency(basePrice)}
            </span>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-1.5 pt-0.5">
          <motion.button
            whileTap={{ scale: 0.94 }}
            disabled={isOut}
            onClick={handleAdd}
            className={`flex-1 flex items-center justify-center gap-1.5
              rounded-xl py-2.5 text-[11px] font-black transition-all
              ${isOut
                ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                : added
                ? "bg-emerald-500 text-white"
                : "storefront-buy-button"
              }`}
          >
            {added ? (
              <><Check className="w-3.5 h-3.5" /> Əlavə edildi</>
            ) : isOut ? (
              <><Ban className="w-3 h-3" /> Bitib</>
            ) : (
              <><ShoppingBag className="w-3.5 h-3.5" /> Səbətə</>
            )}
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={onShare}
            className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center
              hover:bg-slate-200 active:scale-95 transition-all"
          >
            <Share2 className="w-4 h-4 text-slate-600" />
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   PRODUCT CARD — FEED MODE (editorial, large)
══════════════════════════════════════════════════════════════════ */
function FeedCard({
  product,
  saved,
  onSave,
  onShare,
  index,
}: {
  product: Product;
  saved: boolean;
  onSave: () => void;
  onShare: () => void;
  index: number;
}) {
  const addToCart = useApp((s) => s.addToCart);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const offer = productOffer(product);
  const { basePrice, price, stock, discountPercent: discount } = offer;
  const isOut = !offer.available;
  const fresh = freshnessLabel(product);

  const handleAdd = () => {
    if (isOut) return;
    if (!addToCart(product.id, offer.variant?.id, qty)) return;
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  return (
    <motion.div
      initial={{ y: 8 }}
      whileInView={{ y: 0 }}
      viewport={{ once: true, margin: "40px" }}
      transition={{ duration: 0.5, delay: Math.min(index * 0.06, 0.4), ease: [0.22, 1, 0.36, 1] }}
      className="card-product bg-white rounded-3xl overflow-hidden
        shadow-[0_4px_24px_rgba(0,0,0,0.08)] border border-slate-100"
    >
      {/* Image */}
      <div className="card-product-media relative aspect-[4/3] overflow-hidden bg-slate-100">
        <CardProductImage src={getFirstImageUrl(product)} alt={product.name}
          fallback={categoryPhoto({ name: product.name, slug: product.category?.slug })}
          sizes="(max-width: 767px) calc(100vw - 32px), 640px" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />

        {/* Top badges */}
        <div className="absolute top-4 left-4 flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[#B5E935] text-[#051F0A]
            rounded-full px-3 py-1 text-[10px] font-black shadow-lg">
            <Leaf className="w-3 h-3" />
            {fresh ? fresh.toUpperCase() : 'BU GÜN GƏLDİ'}
          </div>
          {discount > 0 && (
            <div className="flex items-center gap-1 bg-red-500 text-white
              rounded-full px-2.5 py-1 text-[10px] font-black shadow-lg">
              <Flame className="w-2.5 h-2.5" />
              -{discount}%
            </div>
          )}
          {flashDealActive(product) && (
            <div className="flex items-center gap-1 bg-gradient-to-r from-orange-500 to-red-500 text-white
              rounded-full px-2.5 py-1 text-[10px] font-black shadow-lg">
              <Zap className="w-2.5 h-2.5" />
              FLASH
            </div>
          )}
        </div>

        {/* Top right */}
        <div className="absolute top-4 right-4 flex flex-col gap-2">
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={onSave}
            className={`w-9 h-9 rounded-full shadow-lg flex items-center justify-center
              ${saved ? "bg-red-500" : "bg-white/90 backdrop-blur-sm"}`}
          >
            <Heart className={`w-4 h-4 ${saved ? "fill-white text-white" : "text-slate-600"}`} />
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={onShare}
            className="w-9 h-9 rounded-full bg-white/90 backdrop-blur-sm shadow-lg
              flex items-center justify-center"
          >
            <Share2 className="w-4 h-4 text-slate-600" />
          </motion.button>
        </div>

        {/* Bottom product name overlay */}
        <div className="absolute bottom-4 left-4 right-4">
          <h3 className="text-white font-black text-xl leading-tight drop-shadow-lg">
            {product.name}
          </h3>
          <div className="flex items-center gap-2 mt-1">
            <MapPin className="w-3 h-3 text-[#B5E935]" />
            <span className="text-[#B5E935] text-xs font-bold">
              {product.originRegion || "Gədəbəy"}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom info */}
      <div className="p-4 space-y-3.5">
        {product.description && (
          <p className="text-sm text-slate-500 line-clamp-2">{product.description}</p>
        )}

        <div className="flex items-center justify-between">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-[#051F0A]">{formatCurrency(price)}</span>
            {discount > 0 && (
              <span className="text-sm text-slate-400 line-through">{formatCurrency(basePrice)}</span>
            )}
          </div>
          {stock > 0 && stock <= 5 && (
            <span className="text-[11px] font-bold text-orange-600 bg-orange-50
              px-2.5 py-1 rounded-full">
              Son {stock} ədəd
            </span>
          )}
        </div>

        {/* Qty + Cart */}
        <div className="flex items-center gap-3">
          {!isOut && (
            <div className="flex items-center gap-1 bg-slate-100 rounded-xl p-1">
              <button
                onClick={() => setQty(Math.max(1, qty - 1))}
                className="w-8 h-8 rounded-lg flex items-center justify-center
                  hover:bg-white transition-all active:scale-95"
              >
                <Minus className="w-3.5 h-3.5 text-slate-600" />
              </button>
              <span className="w-8 text-center text-sm font-black text-slate-700">{qty}</span>
              <button
                onClick={() => setQty(Math.min(stock || 99, qty + 1))}
                className="w-8 h-8 rounded-lg flex items-center justify-center
                  hover:bg-white transition-all active:scale-95"
              >
                <Plus className="w-3.5 h-3.5 text-slate-600" />
              </button>
            </div>
          )}
          <motion.button
            whileTap={{ scale: 0.96 }}
            disabled={isOut}
            onClick={handleAdd}
            className={`flex-1 flex items-center justify-center gap-2
              rounded-2xl py-3 text-sm font-black transition-all duration-300
              ${isOut
                ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                : added
                ? "bg-emerald-500 text-white shadow-lg shadow-emerald-200"
                : "storefront-buy-button"
              }`}
          >
            {added ? (
              <><Check className="w-4 h-4" /> Səbətə əlavə edildi!</>
            ) : isOut ? (
              <><Ban className="w-4 h-4" /> Tükənib</>
            ) : (
              <><ShoppingBag className="w-4 h-4" /> {formatCurrency(price * qty)} - Əlavə et</>
            )}
          </motion.button>
        </div>

        {/* WhatsApp */}
        <a
          href={`https://wa.me/994773676021?text=${encodeURIComponent(`Salam! ${product.name} - ${qty} ədəd sifariş etmək istəyirəm 🌿`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 border-2 border-[#25D366]
            text-[#25D366] font-bold text-xs rounded-2xl py-2.5 w-full
            active:bg-[#25D366] active:text-white transition-all"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
          </svg>
          WhatsApp ilə sifariş ver
        </a>
      </div>
    </motion.div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   UPCOMING PRODUCT CARD (pre-save / notify)
══════════════════════════════════════════════════════════════════ */
/* ══════════════════════════════════════════════════════════════════
   QUICK VIEW BOTTOM SHEET
══════════════════════════════════════════════════════════════════ */
function QuickViewSheet({
  product,
  open,
  onClose,
}: {
  product: Product | null;
  open: boolean;
  onClose: () => void;
}) {
  const addToCart = useApp((s) => s.addToCart);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  if (!product) return null;

  const basePrice = getProductBasePrice(product);
  const price = finalPrice(basePrice, product.discountType, product.discountValue);
  const discount = basePrice > 0 ? Math.round((1 - price / basePrice) * 100) : 0;
  const stock = product.variants?.[0]?.stock ?? 0;
  const isOut = stock <= 0;

  const handleAdd = () => {
    if (isOut) return;
    if (!addToCart(product.id, product.variants?.[0]?.id, qty)) return;
    setAdded(true);
    setTimeout(() => { setAdded(false); onClose(); }, 1500);
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
          />
          {/* Sheet */}
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 350 }}
            className="fixed bottom-0 left-0 right-0 z-50 bg-white
              rounded-t-[32px] max-h-[88vh] overflow-y-auto"
          >
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-12 h-1 bg-slate-200 rounded-full" />
            </div>

            {/* Image */}
            <div className="relative aspect-[4/3] mx-4 rounded-2xl overflow-hidden bg-slate-100">
              <Image
                src={getFirstImageUrl(product)}
                alt={product.name}
                fill
                className="object-cover"
              />
              <button
                onClick={onClose}
                className="absolute top-3 right-3 w-9 h-9 bg-black/40
                  backdrop-blur-sm rounded-full flex items-center justify-center"
              >
                <X className="w-4 h-4 text-white" />
              </button>
              {discount > 0 && (
                <div className="absolute top-3 left-3 bg-red-500 text-white
                  text-xs font-black px-2.5 py-1 rounded-full">
                  -{discount}%
                </div>
              )}
            </div>

            {/* Content */}
            <div className="p-5 space-y-4 pb-safe-bottom pb-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold text-emerald-600 mb-1">
                    {product.originRegion || "Gədəbəy"} · Ekoloji
                  </p>
                  <h2 className="text-xl font-black text-slate-900 leading-tight">
                    {product.name}
                  </h2>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-2xl font-black text-[#051F0A]">{formatCurrency(price)}</p>
                  {discount > 0 && (
                    <p className="text-sm text-slate-400 line-through">{formatCurrency(basePrice)}</p>
                  )}
                </div>
              </div>

              {product.description && (
                <p className="text-sm text-slate-500 leading-relaxed">{product.description}</p>
              )}

              {/* Features */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { icon: <Leaf className="w-4 h-4" />, label: "Ekoloji" },
                  { icon: <ShieldCheck className="w-4 h-4" />, label: "Keyfiyyətli" },
                  { icon: <Truck className="w-4 h-4" />, label: "Çatdırılma" },
                ].map((f) => (
                  <div key={f.label}
                    className="flex flex-col items-center gap-1 bg-slate-50
                      rounded-xl py-2.5 text-center">
                    <span className="text-emerald-600">{f.icon}</span>
                    <span className="text-[10px] font-bold text-slate-600">{f.label}</span>
                  </div>
                ))}
              </div>

              {/* Stock warning */}
              {stock > 0 && stock <= 5 && (
                <div className="flex items-center gap-2 bg-orange-50 border border-orange-100
                  rounded-xl px-3 py-2.5">
                  <TimerOff className="w-4 h-4 text-orange-500 shrink-0" />
                  <p className="text-xs font-bold text-orange-700">
                    Diqqət! Yalnız {stock} ədəd qalıb!
                  </p>
                </div>
              )}

              {/* Qty + Cart */}
              <div className="flex items-center gap-3">
                {!isOut && (
                  <div className="flex items-center gap-1 bg-slate-100 rounded-2xl p-1">
                    <button onClick={() => setQty(Math.max(1, qty-1))}
                      className="w-9 h-9 rounded-xl flex items-center justify-center
                        hover:bg-white transition-all">
                      <Minus className="w-4 h-4 text-slate-600" />
                    </button>
                    <span className="w-9 text-center text-sm font-black">{qty}</span>
                    <button onClick={() => setQty(Math.min(stock||99, qty+1))}
                      className="w-9 h-9 rounded-xl flex items-center justify-center
                        hover:bg-white transition-all">
                      <Plus className="w-4 h-4 text-slate-600" />
                    </button>
                  </div>
                )}
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  disabled={isOut}
                  onClick={handleAdd}
                  className={`flex-1 flex items-center justify-center gap-2
                    rounded-2xl py-3.5 text-sm font-black transition-all
                    ${isOut
                      ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                      : added
                      ? "bg-emerald-500 text-white"
                      : "bg-[#051F0A] text-[#B5E935]"
                    }`}
                >
                  {added ? (
                    <><Check className="w-4 h-4" /> Əlavə edildi!</>
                  ) : isOut ? (
                    <><Ban className="w-4 h-4" /> Tükənib</>
                  ) : (
                    <><ShoppingBag className="w-4 h-4" /> {formatCurrency(price*qty)} - Əlavə et</>
                  )}
                </motion.button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/* ══════════════════════════════════════════════════════════════════
   SAVED DRAWER
══════════════════════════════════════════════════════════════════ */
function SavedDrawer({
  open,
  onClose,
  savedIds,
  products,
  onRemove,
}: {
  open: boolean;
  onClose: () => void;
  savedIds: ID[];
  products: Product[];
  onRemove: (id: ID) => void;
}) {
  const saved = products.filter((p) => savedIds.includes(p.id));

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
          />
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 32, stiffness: 350 }}
            className="fixed right-0 top-0 bottom-0 z-50 bg-white w-80 max-w-full
              shadow-2xl flex flex-col"
          >
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h3 className="font-black text-slate-900 flex items-center gap-2">
                <BookmarkCheck className="w-5 h-5 text-emerald-600" />
                Saxlanılanlar
              </h3>
              <button onClick={onClose}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {saved.length === 0 ? (
                <div className="text-center py-12">
                  <Bookmark className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                  <p className="text-sm font-bold text-slate-500">Hələ saxlanılmayıb</p>
                  <p className="text-xs text-slate-400 mt-1">Məhsul kartındakı ♡ düyməsinə basın</p>
                </div>
              ) : (
                saved.map((p) => {
                  const price = finalPrice(
                    getProductBasePrice(p), p.discountType, p.discountValue
                  );
                  return (
                    <Link
                      key={p.id}
                      href={`/products/${encodeURIComponent(p.slug || p.id)}`}
                      className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50
                        hover:bg-emerald-50 transition group"
                    >
                      <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-slate-200 shrink-0">
                        <Image src={getFirstImageUrl(p)} alt={p.name} fill className="object-cover" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{p.name}</p>
                        <p className="text-xs text-emerald-600 font-bold mt-0.5">
                          {formatCurrency(price)}
                        </p>
                      </div>
                      <button
                        onClick={(e) => { e.preventDefault(); onRemove(p.id); }}
                        className="p-1.5 rounded-lg hover:bg-red-100 transition"
                      >
                        <X className="w-3.5 h-3.5 text-slate-400 hover:text-red-500" />
                      </button>
                    </Link>
                  );
                })
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/* ══════════════════════════════════════════════════════════════════
   MAIN PAGE
══════════════════════════════════════════════════════════════════ */
export default function FreshTodayPage() {
  const hydrated = useHydrated();
  const { data: catalog, isFetching: catalogFetching, isError: catalogFailed, refetch: refetchCatalog } = useProgressiveStorefrontCatalog<{ products: Product[]; categories: Category[]; pagination?: CatalogPagination }>({ products: [], categories: [] });
  const products = useMemo(() => catalog?.products ?? [], [catalog?.products]);
  const categories = useMemo(() => catalog?.categories ?? [], [catalog?.categories]);
  useCatalogStoreSync('fresh-today', catalog?.products, { mode: 'upsert' });

  const [savedIds, setSavedIds] = useLocalStorage<ID[]>("ft-saved", []);
  const [seenStoryIds, setSeenStoryIds] = useLocalStorage<ID[]>("ft-seen", []);

  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [activeTab, setActiveTab] = useState<TabMode>("fresh");
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [visibleWindow, setVisibleWindow] = useState({ category: 'all', count: 16 });
  const visibleCount = visibleWindow.category === activeFilter ? visibleWindow.count : 16;

  const [storySession, setStorySession] = useState<{ products: Product[]; index: number } | null>(null);

  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [showSaved, setShowSaved] = useState(false);

  const [toast, setToast] = useState<{ msg: string; icon?: React.ReactNode } | null>(null);

  const showToast = useCallback((msg: string, icon?: React.ReactNode) => {
    setToast({ msg, icon });
    setTimeout(() => setToast(null), 2200);
  }, []);

  /* Fresh products */
  const [referenceTime] = useState(Date.now);
  const freshProducts = useMemo(() => selectFreshArrivals(products, referenceTime), [products, referenceTime]);
  const arrivalsPreview = useMemo(() => freshProducts.slice(0, 8).map(product => {
    const offer = productOffer(product);
    return {
      id: product.id, productName: product.name, imageSrc: getFirstImageUrl(product),
      region: product.originRegion ?? undefined, viewed: seenStoryIds.includes(product.id),
      pricePerUnit: offer.price > 0 ? formatCurrency(offer.price) : undefined,
    };
  }), [freshProducts, seenStoryIds]);

  /* Upcoming products */
  const upcomingProducts = useMemo(() => {
    if (!products) return [];
    return products.filter(
      (p) => !p.archived && p.statusTags?.includes("upcoming")
    );
  }, [products]);

  /* Category filter */
  const freshCategories = useMemo(() => {
    const ids = new Set(freshProducts.map((p) => p.categoryId));
    return categories.filter((c) => ids.has(c.id));
  }, [freshProducts, categories]);

  const displayProducts = useMemo(() => {
    const list = activeTab === "fresh" ? freshProducts : upcomingProducts;
    if (activeFilter === "all") return list;
    const cat = categories.find((c) => c.slug === activeFilter || c.id === activeFilter);
    if (!cat) return list;
    return list.filter((p) => p.categoryId === cat.id);
  }, [activeTab, freshProducts, upcomingProducts, activeFilter, categories]);

  /* Actions */
  const handleSave = useCallback((id: ID) => {
    setSavedIds((prev) => {
      const has = prev.includes(id);
      showToast(has ? "Siyahıdan çıxarıldı" : "Saxlanıldı!", has ? undefined : <Heart className="w-3.5 h-3.5 fill-red-500 text-red-500" />);
      return has ? prev.filter((x) => x !== id) : [...prev, id];
    });
  }, [setSavedIds, showToast]);

  const handleShare = useCallback(async (product: Product) => {
    const basePrice = getProductBasePrice(product);
    const price = finalPrice(basePrice, product.discountType, product.discountValue);
    const text = `🌿 *${product.name}*\n💰 ${formatCurrency(price)}\n\n📍 Yaylaq — Təzə kənd məhsulları\n\n🛒 Sifariş: ${window.location.origin}/products/${product.slug || product.id}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    try {
      if (navigator.share) await navigator.share({ title: product.name, text, url: window.location.href });
      else window.open(waUrl, "_blank");
    } catch {}
    showToast("Paylaşma linki kopyalandı!");
  }, [showToast]);

  const markStorySeen = useCallback((id: string) => {
    setSeenStoryIds(previous => previous.includes(id) ? previous : [...previous, id]);
  }, [setSeenStoryIds]);

  const openStory = (index: number) => {
    if (!freshProducts[index]) return;
    setStorySession({ products: freshProducts, index });
  };

  return (
    <div className="min-h-screen bg-store-canvas">
     
      {/* ── HEADER ── */}
      <div className="rounded-ui-lg border border-ui-line bg-ui-surface">

        {/* Luxury masthead */}
        <div className="px-4 pt-5 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-700">
                  {hydrated ? todayLabel() : "Bu gün"}
                </p>
              </div>
              <h1 className="mt-1.5 text-[26px] font-black leading-none tracking-tight text-slate-900">
                Bu Gün{' '}
                <span className="bg-gradient-to-r from-emerald-700 via-emerald-600 to-lime-500 bg-clip-text text-transparent">
                  Gələnlər
                </span>
              </h1>
              <p className="mt-1.5 text-[11px] font-medium text-slate-500">
                <span className="font-bold text-emerald-700">{freshProducts.length}</span> təzə seçim
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="font-bold text-amber-600">{upcomingProducts.length}</span> gözlənilir
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* View toggle */}
              <button
                onClick={() => setViewMode(viewMode === "grid" ? "feed" : "grid")}
                aria-label={viewMode === "grid" ? "Lent görünüşünə keç" : "Şəbəkə görünüşünə keç"}
                className="w-9 h-9 rounded-xl bg-white border border-slate-200
                  flex items-center justify-center shadow-sm active:scale-95 transition-all"
              >
              {viewMode === "grid" ? (
                <svg className="w-4 h-4 text-slate-600" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2.5">
                  <rect x="3" y="3" width="8" height="11" rx="2" />
                  <rect x="13" y="3" width="8" height="11" rx="2" />
                  <rect x="3" y="17" width="18" height="4" rx="2" />
                </svg>
              ) : (
                <svg className="w-4 h-4 text-slate-600" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2.5">
                  <rect x="3" y="3" width="8" height="8" rx="2" />
                  <rect x="13" y="3" width="8" height="8" rx="2" />
                  <rect x="3" y="13" width="8" height="8" rx="2" />
                  <rect x="13" y="13" width="8" height="8" rx="2" />
                </svg>
              )}
            </button>

            {/* Saved */}
            <motion.button
              whileTap={{ scale: 0.92 }}
              onClick={() => setShowSaved(true)}
              className="relative w-9 h-9 rounded-xl bg-white border border-slate-200
                flex items-center justify-center shadow-sm"
            >
              <Bookmark className="w-4 h-4 text-slate-600" />
              <AnimatePresence>
                {savedIds.length > 0 && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] bg-red-500
                      rounded-full text-[9px] font-black text-white flex items-center justify-center px-1"
                  >
                    {savedIds.length}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
            </div>
          </div>
        </div>

        {/* ── TABS ── */}
        <div className="flex items-center gap-2 px-4 pb-2.5 pt-1">
          {(["fresh", "upcoming"] as TabMode[]).map((tab) => {
            const count = tab === "fresh" ? freshProducts.length : upcomingProducts.length;
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => { setActiveTab(tab); setActiveFilter("all"); }}
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-black
                  transition-all duration-200 ${active
                    ? "bg-[#051F0A] text-[#B5E935] shadow-lg"
                    : "bg-white text-slate-500 border border-slate-200"
                  }`}
              >
                {tab === "fresh" ? (
                  <><Leaf className="w-3 h-3" /> Bu Gün</>
                ) : (
                  <><Clock className="w-3 h-3" /> Gələcək · İstək siyahım</>
                )}
                <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full ${
                  active ? "bg-[#B5E935]/20 text-[#B5E935]" : "bg-slate-100 text-slate-500"
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* ── CATEGORY FILTERS ── */}
        {activeTab === "fresh" && freshCategories.length > 0 && (
          <div className="flex items-center gap-1.5 px-4 pb-3 overflow-x-auto scrollbar-hide">
            <button
              onClick={() => setActiveFilter("all")}
              className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-bold transition-all ${
                activeFilter === "all"
                  ? "bg-[#B5E935] text-[#051F0A]"
                  : "bg-white text-slate-500 border border-slate-200"
              }`}
            >
              Hamısı
            </button>
            {freshCategories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveFilter(cat.id)}
                className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-bold transition-all ${
                  activeFilter === cat.id
                    ? "bg-[#B5E935] text-[#051F0A]"
                    : "bg-white text-slate-500 border border-slate-200"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── MAIN CONTENT ── */}
      <div className="mx-auto w-full max-w-[var(--sf-content-width)] space-y-4 px-3 py-4 pb-24">
        {activeTab === 'fresh' && <FreshTodayStoryBar title="Yeni məhsullara yaxından bax" stories={arrivalsPreview} showCatalogLink={false} onOpenStory={openStory} />}
        {catalogFailed && (
          <div role="status" className="mb-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            Məhsulların hamısı yüklənmədi. <button type="button" onClick={() => void refetchCatalog()} className="min-h-11 font-bold underline">Yenidən yoxla</button>
          </div>
        )}
        {catalogFetching && (!products.length || catalog?.pagination?.hasMore) && (
          <p role="status" className="mb-3 p-2 text-sm text-emerald-900">Məhsullar yüklənir…</p>
        )}
        {activeTab === "fresh" && <Link href="/fresh-today/wishlist" className="mb-4 flex min-h-11 items-center justify-end text-xs font-bold text-[#133c2c]">Gələcək məhsullar · İstək siyahım və ayırmalarım →</Link>}
        {activeTab === "upcoming" ? <FreshReservations /> : catalogFetching && !displayProducts.length ? null : displayProducts.length > 0 ? (
          activeTab === "fresh" ? (
            viewMode === "grid" ? (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                {displayProducts.slice(0, visibleCount).map((p, i) => (
                  <GridCard
                    key={p.id}
                    product={p}
                    index={i}
                    saved={savedIds.includes(p.id)}
                    onSave={() => handleSave(p.id)}
                    onQuickView={() => setQuickViewProduct(p)}
                    onStory={() => openStory(freshProducts.findIndex(product => product.id === p.id))}
                    onShare={() => handleShare(p)}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                {displayProducts.slice(0, visibleCount).map((p, i) => (
                  <FeedCard
                    key={p.id}
                    product={p}
                    index={i}
                    saved={savedIds.includes(p.id)}
                    onSave={() => handleSave(p.id)}
                    onShare={() => handleShare(p)}
                  />
                ))}
              </div>
            )
          ) : null
        ) : (
          /* Empty state */
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center py-20 text-center"
          >
            <motion.div
              animate={{ y: [0, -8, 0] }}
              transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut" }}
            >
              {activeTab === "fresh" ? (
                <Leaf className="w-16 h-16 text-slate-200" />
              ) : (
                <Calendar className="w-16 h-16 text-slate-200" />
              )}
            </motion.div>
            <h3 className="mt-5 text-lg font-black text-slate-700">
              {activeTab === "fresh" ? "Bu gün yeni məhsul yoxdur" : "Gözlənilən məhsul yoxdur"}
            </h3>
            <p className="text-sm text-slate-400 mt-1.5">
              {activeTab === "fresh"
                ? "Sabah daha çox olacaq 🌱"
                : "Tezliklə yeni məhsullar gəlir!"
              }
            </p>
            <Link
              href="/products"
              className="mt-6 inline-flex items-center gap-2 rounded-full
                bg-[#051F0A] px-6 py-3 text-sm font-bold text-[#B5E935]
                shadow-xl active:scale-95 transition-all"
            >
              <ShoppingBag className="w-4 h-4" />
              Bütün məhsullar
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>
        )}

        {/* ── HAZIR SƏBƏT İDEYALARI — yalnız "fresh" tab-da ── */}
        {activeTab === 'fresh' && <BasketIdeasCatalog variant="catalog" />}

        {/* ── BOTTOM CTA ── */}
        {activeTab === 'fresh' && visibleCount < displayProducts.length && (
          <button type="button" onClick={() => setVisibleWindow({ category: activeFilter, count: visibleCount + 16 })}
            className="mt-4 min-h-11 w-full rounded-full border border-[#b8c7ac] bg-ui-surface px-4 text-sm font-bold text-[#20392c] motion-safe:transition-transform motion-safe:active:scale-[.98]">
            Daha çox məhsul göstər ({visibleCount} / {displayProducts.length})
          </button>
        )}

        {displayProducts.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mt-6 relative overflow-hidden rounded-3xl
              bg-[#051F0A] p-6 text-center"
          >
            {/* Decorative blobs */}
            <div className="absolute -top-8 -right-8 w-32 h-32 bg-[#B5E935]/20
              rounded-full blur-2xl" />
            <div className="absolute -bottom-8 -left-8 w-32 h-32 bg-emerald-500/20
              rounded-full blur-2xl" />

            <div className="relative z-10">
              <motion.div
                animate={{ rotate: [0, 5, -5, 0], scale: [1, 1.05, 1] }}
                transition={{ repeat: Infinity, duration: 4 }}
              >
                <Crown className="w-10 h-10 text-[#B5E935] mx-auto" />
              </motion.div>
              <h2 className="mt-3 text-lg font-black text-white">
                Gələcək məhsullardan<br />ilk siz xəbərdar olun!
              </h2>
              <p className="mt-2 text-xs text-white/50 max-w-xs mx-auto">
                Bəyəndiyiniz məhsulları saxlayın, gələn kimi bildiriş alın
              </p>
              <div className="mt-4 flex flex-col gap-2.5">
                <button
                  onClick={() => setActiveTab("upcoming")}
                  className="flex items-center justify-center gap-2 bg-[#B5E935]
                    text-[#051F0A] font-black text-sm rounded-2xl py-3
                    active:scale-95 transition-all"
                >
                  <Bell className="w-4 h-4" />
                  Gələcək məhsulları gör ({upcomingProducts.length})
                </button>
                <Link
                  href="/products"
                  className="flex items-center justify-center gap-2 border border-white/20
                    text-white/70 font-bold text-sm rounded-2xl py-3
                    active:bg-white/10 transition-all"
                >
                  Bütün məhsullar <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </div>

      {/* ── STORY VIEWER ── */}
      {storySession && <StoryViewer
        products={storySession.products}
        startIndex={storySession.index}
        onClose={() => setStorySession(null)}
        onView={markStorySeen}
      />}

      {/* ── QUICK VIEW ── */}
      <QuickViewSheet
        product={quickViewProduct}
        open={!!quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />

      {/* ── SAVED DRAWER ── */}
      <SavedDrawer
        open={showSaved}
        onClose={() => setShowSaved(false)}
        savedIds={savedIds}
        products={products ?? []}
        onRemove={handleSave}
      />
    </div>
  );
}