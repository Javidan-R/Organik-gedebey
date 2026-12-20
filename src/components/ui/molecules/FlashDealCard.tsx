// src/components/ui/molecules/FlashDealCard.tsx
'use client';

import { motion } from '@/lib/motion';
import { ShoppingCart, Flame, Star, Zap } from 'lucide-react';
import Image from '@/components/StorefrontImage';
import type { Product } from '@/lib/store';
import { useApp } from '@/lib/store';

export interface FlashDealCardProps {
  // Həm tam Product modelini, həm də xüsusi endirim obyektini dəstəkləyir
  product: Product | {
    id: string;
    name: string;
    image?: string;
    images?: Array<{ url: string; alt?: string }>;
    basePrice?: number;
    originalPrice?: number;
    discountedPrice?: number;
    currency?: string;
    rating?: number;
    unit?: string;
  };
  dealPrice?: number;
  originalPrice?: number;
  variantId?: string;
  stock?: number;
  endsAt?: number;
  sold?: number;
  total?: number;
  onAddToCart?: () => void;
  onClick?: () => void;
}

export function FlashDealCard({
  product,
  dealPrice,
  originalPrice,
  variantId,
  stock = 0,
  onAddToCart,
  onClick,
}: FlashDealCardProps) {
  const storeAddToCart = useApp((state) => state.addToCart);

  // Qiymətlərin hesablanması
  const origPrice = Number(
    originalPrice ?? (('originalPrice' in product && product.originalPrice) || ('price' in product && product.price) || ('basePrice' in product && product.basePrice) || 0)
  );

  const finalDiscountPrice = Number(
    dealPrice ??
    ('discountedPrice' in product ? product.discountedPrice : origPrice)
  );

  const discountPercent = origPrice > 0 && finalDiscountPrice < origPrice
    ? Math.round(((origPrice - finalDiscountPrice) / origPrice) * 100)
    : 0;

  // Şəkil linki
  const imgSrc =
    ('images' in product && product.images?.[0]?.url) ||
    ('image' in product && product.image) ||
    '/images/home/yaylaq-sufre.jpg';


  const handleCartClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onAddToCart) {
      onAddToCart();
    } else {
      storeAddToCart(product.id, variantId, 1);
    }
  };

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
      onClick={onClick}
      className="relative flex flex-col sm:flex-row bg-ui-surface rounded-ui-lg overflow-hidden border border-amber-200/80 shadow-ui-raised hover:shadow-xl transition-all cursor-pointer group"
    >
      {/* Parıltı süpürməsi — hover-da kartın üzərindən keçir */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -translate-x-[130%] bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[130%]"
      />

      {/* Endirim Bədci */}
      {discountPercent > 0 && <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 bg-gradient-to-r from-red-600 to-amber-600 text-white text-[11px] font-black px-3 py-1 rounded-full shadow-md">
        <Flame className="w-3.5 h-3.5 fill-white animate-pulse" />
        <span>-{discountPercent}% ENDİRİM</span>
      </div>}

      {/* Şəkil Bloku */}
      <div className="relative w-full sm:w-52 aspect-square sm:aspect-auto shrink-0 bg-slate-50 overflow-hidden">
        <Image
          src={imgSrc}
          alt={product.name}
          fill
          sizes="(max-width: 640px) 100vw, 220px"
          className="object-cover group-hover:scale-[1.08] group-hover:rotate-[0.5deg] transition-transform duration-700 ease-out"
        />

        {/* Reytinq */}
        {'rating' in product && product.rating ? (
          <div className="absolute bottom-3 left-3 bg-white/95 backdrop-blur-xs px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
            <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
            <span className="text-[11px] font-bold text-slate-800">{product.rating}</span>
          </div>
        ) : null}
      </div>

      {/* Məlumat və Satış Detalları */}
      <div className="p-5 flex flex-col justify-between flex-1 gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-amber-700 text-[11px] font-bold uppercase tracking-wider mb-1">
            <Zap className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
            <span>Günün Seçimi</span>
          </div>
          <h3 className="text-base font-bold text-slate-900 group-hover:text-emerald-700 transition-colors line-clamp-1">
            {product.name}
          </h3>
        </div>

        {/* Qiymət Bloku */}
        <div className="flex items-baseline gap-2.5">
          <span className="text-2xl font-black text-red-600 tracking-tight">
            ₼{finalDiscountPrice.toFixed(2)}
          </span>
          {origPrice > finalDiscountPrice && (
            <span className="text-sm font-semibold text-slate-400 line-through">
              ₼{origPrice.toFixed(2)}
            </span>
          )}
        </div>

        <p className="text-xs font-bold text-slate-600">Stokda: {stock} ədəd</p>

        {/* Səbətə At Düyməsi */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={handleCartClick}
          disabled={stock <= 0}
          className="w-full mt-1 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <ShoppingCart className="w-4 h-4" />
          {stock > 0 ? 'Səbətə Əlavə Et' : 'Stokda yoxdur'}
        </motion.button>
      </div>
    </motion.div>
  );
}