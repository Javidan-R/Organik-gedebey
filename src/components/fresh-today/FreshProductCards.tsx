'use client';

import { useState } from 'react';
import { motion } from '@/lib/motion';
import {
  Leaf,
  Heart,
  Share2,
  Zap,
  Flame,
  TimerOff,
  Star,
  Minus,
  Plus,
  Check,
  Ban,
  ShoppingBag,
  Play,
  MapPin,
} from 'lucide-react';
import { CardProductImage } from '@/components/ui/molecules/CardProductImage';
import { categoryPhoto } from '@/lib/storefront/category-photo';
import { useApp } from '@/lib/store';
import { productOffer } from '@/lib/commerce/product-offer';
import { avgRating } from '@/lib/calc';
import { getFirstImageUrl, formatCurrency } from '@/utils/product';
import type { Product } from '@/types/products';
import { freshnessLabel, flashDealActive } from './fresh-today-utils';

/* ══════════════════════════════════════════════════════════════════
   PRODUCT CARD — GRID MODE (compact, premium)
══════════════════════════════════════════════════════════════════ */
export function GridCard({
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
export function FeedCard({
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
