'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from '@/lib/motion';
import {
  Leaf,
  X,
  Zap,
  Flame,
  Play,
  Pause,
  Check,
  Ban,
  ShoppingBag,
  Share2,
} from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { useApp } from '@/lib/store';
import { productOffer } from '@/lib/commerce/product-offer';
import { getFirstImageUrl, formatCurrency } from '@/utils/product';
import type { Product } from '@/types/products';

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
export function StoryViewer({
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
