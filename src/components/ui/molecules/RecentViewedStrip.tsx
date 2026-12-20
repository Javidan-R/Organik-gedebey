// src/components/ui/molecules/RecentViewedStrip.tsx
'use client';

import React, { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence } from '@/lib/motion';
import { Clock, Eye, ShoppingCart, Check, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import Image from '@/components/StorefrontImage';
import type { Product } from '@/lib/store';

export interface RecentViewedStripProps {
  products?: Product[] | any[];
  currency?: string;
  addToCart?: (product: any, qty?: number) => void;
  onProductClick?: (product: any) => void;
  onClearRecent?: () => void;
}

export function RecentViewedStrip({
  products = [],
  currency = '₼',
  addToCart,
  onProductClick,
  onClearRecent,
}: RecentViewedStripProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const safeProducts = products || [];

  const updateScrollButtons = () => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setCanScrollLeft(scrollLeft > 10);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10);
    }
  };

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener('resize', updateScrollButtons);
    return () => window.removeEventListener('resize', updateScrollButtons);
  }, [safeProducts.length]);

  const handleScroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = direction === 'left' ? -280 : 280;
      scrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleAddToCart = (e: React.MouseEvent, product: any) => {
    e.stopPropagation();
    if (addToCart) {
      addToCart(product, 1);
      setJustAddedId(product.id);
      setTimeout(() => setJustAddedId(null), 1200);
    }
  };

  if (!safeProducts.length) return null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="py-4 select-none relative"
    >
      {/* Başlıq və Nəzarət Paneli */}
      <div className="flex items-center justify-between mb-3 px-1 md:px-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 shadow-xs">
            <Clock className="w-4 h-4 text-emerald-700" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
              Son Baxdıqlarınız
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-100">
                {safeProducts.length} məhsul
              </span>
            </h2>
            <p className="text-xs text-slate-500 hidden sm:block">
              Seçiminizə qaldığınız yerdən rahatlıqla davam edin
            </p>
          </div>
        </div>

        {/* Oxlar və Təmizlə düyməsi */}
        <div className="flex items-center gap-2">
          {onClearRecent && (
            <button
              onClick={onClearRecent}
              className="text-xs text-slate-400 hover:text-rose-600 transition-colors mr-2 cursor-pointer"
            >
              Təmizlə
            </button>
          )}

          <div className="hidden sm:flex items-center gap-1">
            <button
              onClick={() => handleScroll('left')}
              disabled={!canScrollLeft}
              className={`p-1.5 rounded-full border transition-all ${
                canScrollLeft
                  ? 'bg-white border-slate-200 text-slate-700 shadow-xs hover:bg-slate-50 cursor-pointer'
                  : 'bg-slate-50 border-slate-100 text-slate-300 cursor-not-allowed'
              }`}
              aria-label="Sola sürüşdür"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleScroll('right')}
              disabled={!canScrollRight}
              className={`p-1.5 rounded-full border transition-all ${
                canScrollRight
                  ? 'bg-white border-slate-200 text-slate-700 shadow-xs hover:bg-slate-50 cursor-pointer'
                  : 'bg-slate-50 border-slate-100 text-slate-300 cursor-not-allowed'
              }`}
              aria-label="Sağa sürüşdür"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Sürüşən Zolaq */}
      <div
        ref={scrollRef}
        onScroll={updateScrollButtons}
        className="flex gap-3.5 overflow-x-auto no-scrollbar scroll-smooth py-2 px-1"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {safeProducts.map((product, index) => {
          // Təhlükəsiz Şəkil Seçimi
          const imgSrc =
            product.images?.[0]?.url ||
            product.image ||
            '/images/home/yaylaq-sufre.jpg';

          // Təhlükəsiz Qiymət Təyini
          const price = Number(
            product.variants?.[0]?.price ?? product.basePrice ?? product.price ?? 0
          );

          const isAdded = justAddedId === product.id;
          const region = product.originRegion || 'Gədəbəy';

          return (
            <motion.div
              key={product.id || index}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: index * 0.04 }}
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onProductClick?.(product)}
              className="group flex-shrink-0 w-36 sm:w-40 bg-ui-surface rounded-ui overflow-hidden border border-emerald-100/70 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
            >
              {/* Şəkil Konteyneri */}
              <div className="relative w-full aspect-square bg-[#fbfbf9] overflow-hidden">
                <Image
                  src={imgSrc}
                  alt={product.name || 'Məhsul'}
                  fill
                  sizes="160px"
                  className="object-cover group-hover:scale-108 transition-transform duration-500 ease-out"
                />

                {/* Region Bədci */}
                <div className="absolute top-2 left-2 z-10 bg-white/90 backdrop-blur-xs text-[10px] font-semibold text-emerald-800 px-2 py-0.5 rounded-md shadow-2xs">
                  {region}
                </div>

                {/* Tez Baxış İkonu */}
                <div className="absolute inset-0 bg-black/15 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <div className="p-2 rounded-full bg-white/90 text-slate-700 shadow-xs">
                    <Eye className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>

              {/* Məlumat və Qiymət */}
              <div className="p-2.5 flex flex-col flex-1 justify-between gap-1.5">
                <div>
                  <h3 className="text-xs font-bold text-slate-800 truncate group-hover:text-emerald-700 transition-colors">
                    {product.name}
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    {product.unit ? `1 ${product.unit}` : 'Təbii kənd məhsulu'}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-50 mt-1">
                  <span className="text-xs sm:text-sm font-black text-emerald-700 tracking-tight">
                    {price.toFixed(2)} {currency}
                  </span>

                  {/* Sürətli Səbət Düyməsi */}
                  {addToCart && (
                    <motion.button
                      whileTap={{ scale: 0.85 }}
                      onClick={(e) => handleAddToCart(e, product)}
                      className={`p-1.5 rounded-xl transition-all cursor-pointer ${
                        isAdded
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white'
                      }`}
                      aria-label="Səbətə at"
                    >
                      {isAdded ? (
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      ) : (
                        <ShoppingCart className="w-3.5 h-3.5" />
                      )}
                    </motion.button>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </motion.section>
  );
}