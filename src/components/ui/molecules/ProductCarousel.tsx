'use client';

import React, { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence } from '@/lib/motion';
import { ChevronLeft, ChevronRight, Heart, ShoppingCart, Check, Sparkles, MapPin } from 'lucide-react';
import Image from '@/components/StorefrontImage';

import type { Product } from '@/lib/store';
import { useWishlist } from '@/hooks/useWishlist';

type CarouselProduct = Product & { discount?: number };

export interface ProductCarouselProps {
  products?: CarouselProduct[];
  currency?: string;
  addToCart?: (product: Product, qty?: number) => void;
  onProductClick?: (product: Product) => void;
  title?: string;
}

export function ProductCarousel({
  products = [],
  currency = '₼',
  addToCart,
  onProductClick,
}: ProductCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [addedId, setAddedId] = useState<string | null>(null);

  // Arzu siyahısı (Wishlist) dəstəyi
  const [wishlist, toggleWishlist] = useWishlist();

  const safeProducts = products || [];

  const checkScroll = () => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setCanScrollLeft(scrollLeft > 10);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10);
    }
  };

  useEffect(() => {
    checkScroll();
    window.addEventListener('resize', checkScroll);
    return () => window.removeEventListener('resize', checkScroll);
  }, [safeProducts.length]);

  const handleScroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = scrollRef.current.clientWidth * 0.75;
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  const handleAddToCart = (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    if (addToCart) {
      addToCart(product, 1);
      setAddedId(product.id);
      setTimeout(() => setAddedId(null), 1200);
    }
  };

  if (!safeProducts.length) {
    return null;
  }

  return (
    <div className="relative group/carousel w-full py-2">
      {/* Sol Ox Düyməsi */}
      <AnimatePresence>
        {canScrollLeft && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => handleScroll('left')}
            className="absolute -left-3 md:-left-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 md:w-11 md:h-11 rounded-full bg-white/95 text-slate-800 shadow-lg border border-emerald-100 flex items-center justify-center cursor-pointer hover:bg-emerald-50 hover:text-emerald-700 transition-all backdrop-blur-xs"
            aria-label="Əvvəlki"
          >
            <ChevronLeft className="w-5 h-5" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Sağ Ox Düyməsi */}
      <AnimatePresence>
        {canScrollRight && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => handleScroll('right')}
            className="absolute -right-3 md:-right-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 md:w-11 md:h-11 rounded-full bg-white/95 text-slate-800 shadow-lg border border-emerald-100 flex items-center justify-center cursor-pointer hover:bg-emerald-50 hover:text-emerald-700 transition-all backdrop-blur-xs"
            aria-label="Növbəti"
          >
            <ChevronRight className="w-5 h-5" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Sürüşən Məhsul Karuseli */}
      <div
        ref={scrollRef}
        onScroll={checkScroll}
        className="flex gap-3.5 sm:gap-4 overflow-x-auto scroll-smooth no-scrollbar py-2 px-1 snap-x snap-mandatory"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {safeProducts.map((product, index) => {
          // Təhlükəsiz Şəkil Seçimi
          const imgSrc =
            product.images?.[0]?.url ||
            product.image ||
            '/images/home/yaylaq-sufre.jpg';

          // Təhlükəsiz Qiymət Təyini
          const currentPrice = Number(
            product.variants?.[0]?.price ?? product.basePrice ?? product.price ?? 0
          );

          const discountValue = product.discountValue ?? product.discount ?? 0;
          const hasDiscount = Boolean(discountValue && discountValue > 0);
          const isWishlisted = wishlist?.includes(product.id);
          const isJustAdded = addedId === product.id;

          const region = product.originRegion || 'Gədəbəy';

          return (
            <motion.div
              key={product.id || index}
              className="flex-shrink-0 w-[175px] sm:w-[210px] md:w-[230px] snap-start"
              whileHover={{ y: -4 }}
              transition={{ duration: 0.2 }}
            >
              <div
                onClick={() => onProductClick?.(product)}
                className="group relative flex flex-col h-full bg-ui-surface rounded-ui-lg overflow-hidden border border-emerald-100/80 shadow-xs hover:shadow-xl transition-all duration-300 cursor-pointer"
              >
                {/* Şəkil və Yuxarı Nişanlar */}
                <div className="relative aspect-square w-full bg-[#f9faf7] overflow-hidden">
                  <Image
                    src={imgSrc}
                    alt={product.name || 'Məhsul'}
                    fill
                    sizes="(max-width: 640px) 175px, 230px"
                    className="object-cover group-hover:scale-108 transition-transform duration-500 ease-out"
                  />

                  {/* Endirim Bədci */}
                  {hasDiscount && (
                    <div className="absolute top-2.5 left-2.5 bg-gradient-to-r from-red-600 to-amber-600 text-white text-[10px] font-extrabold px-2.5 py-0.8 rounded-full shadow-md">
                      Endirim
                    </div>
                  )}

                  {/* Təbii/Eko etiketi */}
                  {!hasDiscount && product.isOrganic !== false && (
                    <div className="absolute top-2.5 left-2.5 bg-emerald-600/90 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-xs">
                      <Sparkles className="w-2.5 h-2.5" />
                      100% Təbii
                    </div>
                  )}

                  {/* Arzu siyahısına əlavə et (Wishlist) */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleWishlist?.(product.id);
                    }}
                    className={`absolute top-2.5 right-2.5 p-2 rounded-full backdrop-blur-md transition-all cursor-pointer ${
                      isWishlisted
                        ? 'bg-rose-50 text-rose-600 shadow-md scale-105'
                        : 'bg-white/80 text-slate-500 hover:text-rose-500 hover:bg-white shadow-xs'
                    }`}
                    aria-label="Bəyən"
                  >
                    <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-rose-500' : ''}`} />
                  </button>

                  {/* Mənşə / Region */}
                  <div className="absolute bottom-2 left-2.5 flex items-center gap-1 text-[10px] font-semibold text-slate-700 bg-white/90 backdrop-blur-md px-2 py-0.5 rounded-md shadow-xs">
                    <MapPin className="w-2.5 h-2.5 text-emerald-600" />
                    <span>{region}</span>
                  </div>
                </div>

                {/* Məlumat və Qiymət Bloku */}
                <div className="p-3.5 flex flex-col flex-1 justify-between gap-2.5 bg-white">
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-800 line-clamp-2 leading-snug group-hover:text-emerald-700 transition-colors">
                      {product.name}
                    </h3>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Vahid: {product.unit || 'kq/ədəd'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-slate-50">
                    <div>
                      <p className="text-base sm:text-lg font-black text-emerald-700 tracking-tight">
                        {currentPrice.toFixed(2)} {currency}
                      </p>
                    </div>

                    {/* Səbətə at düyməsi */}
                    <motion.button
                      whileTap={{ scale: 0.9 }}
                      onClick={(e) => handleAddToCart(e, product)}
                      className={`p-2.5 rounded-2xl flex items-center justify-center transition-all cursor-pointer shadow-xs ${
                        isJustAdded
                          ? 'bg-emerald-600 text-white scale-105 shadow-emerald-500/30'
                          : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white'
                      }`}
                      aria-label="Səbətə at"
                    >
                      {isJustAdded ? (
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      ) : (
                        <ShoppingCart className="w-4 h-4 stroke-[2]" />
                      )}
                    </motion.button>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}