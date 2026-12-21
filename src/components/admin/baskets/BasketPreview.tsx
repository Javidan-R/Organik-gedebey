// src/components/admin/baskets/BasketPreview.tsx
'use client';

import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { ShoppingBag, TrendingUp, Award, Sparkles } from 'lucide-react';
import { formatCurrency } from '@/utils/product';
import type { Basket, FormVariant } from '@/types/basket';
import type { Product } from '@/types/products';
import type { SelectedProductItem } from './BasketEditModal';
import StorefrontImage from '@/components/StorefrontImage';

interface BasketPreviewProps {
  basket: Partial<Basket>;
  variants: FormVariant[];
  selectedProducts: Pick<SelectedProductItem, 'productId' | 'productVariantId' | 'quantity'>[];
  products: Product[];
}

export default function BasketPreview({
  basket,
  variants,
  selectedProducts,
  products,
}: BasketPreviewProps) {
  const primaryVariant =
    variants.find((v) => v.variant === 'standard') ??
    variants.find((v) => Number(v.stock ?? 0) > 0) ??
    variants[0];
  const price = primaryVariant ? parseFloat(primaryVariant.price || '0') : 0;
  const originalPrice = primaryVariant?.originalPrice
    ? parseFloat(primaryVariant.originalPrice)
    : null;
  const discount = originalPrice
    ? Math.round(((originalPrice - price) / originalPrice) * 100)
    : basket.discount || 0;

  const productNames = useMemo(() => {
    return selectedProducts
      .map(sp => {
        const product = products.find(p => p.id === sp.productId);
        return product?.name || '';
      })
      .filter(Boolean)
      .slice(0, 5);
  }, [selectedProducts, products]);

  // Maya dəyəri: real costPrice + arrivalCost (satış qiyməti DEYİL!)
  const { totalCost, costComplete } = useMemo(() => {
    let cost = 0;
    let complete = selectedProducts.length > 0;
    for (const sp of selectedProducts) {
      const product = products.find((p) => p.id === sp.productId);
      if (!product) { complete = false; continue; }
      const variant = sp.productVariantId
        ? product.variants?.find(v => v.id === sp.productVariantId)
        : product.variants?.find(v => v.isDefault) ?? product.variants?.[0];
      if (!variant) { complete = false; continue; }
      const rawCost = variant.costPrice ?? product.costPrice;
      if (rawCost == null || !Number.isFinite(Number(rawCost))) {
        complete = false;
        continue;
      }
      cost += (Number(rawCost) + Number(variant.arrivalCost ?? 0)) * (Number(sp.quantity) || 0);
    }
    return { totalCost: cost, costComplete: complete };
  }, [selectedProducts, products]);

  const profit = price - totalCost;
  const margin = price > 0 ? (profit / price) * 100 : 0;

  return (
    <div className="bg-gradient-to-br from-emerald-50 via-white to-slate-50 rounded-3xl p-6 border border-emerald-100 shadow-lg">
      <div className="flex items-center gap-2 mb-4">
        <ShoppingBag className="w-5 h-5 text-emerald-600" />
        <h3 className="font-bold text-gray-900">Canlı önizləmə</h3>
      </div>

      {/* Preview Card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-ui-surface rounded-ui overflow-hidden shadow-ui-raised border border-ui-line"
      >
        {/* Image Placeholder */}
        <div className="relative aspect-video bg-gradient-to-br from-emerald-100 to-green-100 flex items-center justify-center">
          {basket.media?.[0]?.url ? (
            <StorefrontImage
              src={basket.media[0].url}
              alt=""
              fill
              sizes="(max-width: 768px) 100vw, 400px"
              className="object-cover"
            />
          ) : (
            <ShoppingBag className="w-16 h-16 text-emerald-300" />
          )}
        </div>

        {/* Badges */}
        <div className="relative -mt-8 px-4 flex gap-2">
          {(basket.bestseller || basket.trending || basket.new) && (
            <div className="flex gap-2">
              {basket.bestseller && (
                <div className="bg-amber-500 text-white px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 shadow-lg">
                  <Award className="w-3 h-3" /> BESTSELLER
                </div>
              )}
              {basket.trending && (
                <div className="bg-red-500 text-white px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 shadow-lg">
                  <TrendingUp className="w-3 h-3" /> TREND
                </div>
              )}
              {basket.new && (
                <div className="bg-emerald-600 text-white px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 shadow-lg">
                  <Sparkles className="w-3 h-3" /> YENİ
                </div>
              )}
            </div>
          )}
        </div>

        {/* Content */}
        <div className="p-4 space-y-3">
          <div>
            <h4 className="text-lg font-black text-gray-900">
              {basket.name || 'Səbət adı'}
            </h4>
            {basket.tagline && (
              <p className="text-sm text-gray-500 mt-1">{basket.tagline}</p>
            )}
          </div>

          {/* Type Badge */}
          <div className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full text-xs font-semibold">
            {basket.type === 'gence' && '🌅 Gəncə'}
            {basket.type === 'gedebey' && '🏔 Gədəbəy'}
            {basket.type === 'sheki' && '🏛 Şəki'}
            {basket.type === 'lenkaran' && '🌊 Lənkəran'}
            {basket.type === 'ramazan' && '🌙 Ramazan'}
            {basket.type === 'custom' && '✨ Xüsusi'}
          </div>

          {/* Products Preview */}
          {productNames.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Tərkib ({selectedProducts.length} məhsul)
              </p>
              <div className="space-y-1">
                {productNames.map((name, i) => (
                  <div key={i} className="text-xs text-gray-600 flex items-center gap-1">
                    <span className="text-emerald-500">•</span>
                    {name}
                  </div>
                ))}
                {selectedProducts.length > 5 && (
                  <p className="text-xs text-gray-400">+{selectedProducts.length - 5} daha...</p>
                )}
              </div>
            </div>
          )}

          {/* Price */}
          <div className="flex items-baseline gap-2 pt-2 border-t border-gray-100">
            <span className="text-2xl font-black text-emerald-600">
              {formatCurrency(price)}
            </span>
            <span className="text-sm font-bold text-gray-400">AZN</span>
            {originalPrice && (
              <>
                <span className="text-sm text-gray-400 line-through">
                  {formatCurrency(originalPrice)}
                </span>
                {discount > 0 && (
                  <span className="text-xs font-bold text-red-500 bg-red-50 px-2 py-0.5 rounded-full">
                    -{discount}%
                  </span>
                )}
              </>
            )}
          </div>

          {/* Margin Info */}
          {selectedProducts.length > 0 && (
            <div className={`rounded-xl p-3 ${costComplete ? 'bg-gray-50' : 'bg-amber-50 border border-amber-200'}`}>
              <div className="flex items-center justify-between">
                <div className="text-xs text-gray-500">
                  <span>Mənfəət: </span>
                  <span className={`font-semibold ${costComplete ? 'text-gray-700' : 'text-amber-700'}`}>
                    {costComplete ? formatCurrency(profit) : 'Maya natamam'}
                  </span>
                </div>
                <div className="text-xs">
                  <span className="text-gray-500">Marja: </span>
                  <span className={`font-bold ${!costComplete ? 'text-amber-600' : margin >= 20 ? 'text-emerald-600' : margin >= 10 ? 'text-amber-600' : 'text-red-600'}`}>
                    {costComplete ? `${margin.toFixed(1)}%` : '—'}
                  </span>
                </div>
              </div>
              {!costComplete && (
                <p className="mt-1.5 text-[10px] font-semibold text-amber-700">
                  Bəzi məhsullarda maya dəyəri (costPrice) qeyd olunmayıb — dəqiq mənfəət üçün məhsul kartlarında maya dəyərini doldurun.
                </p>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
