'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from '@/lib/motion';
import {
  X,
  Leaf,
  ShieldCheck,
  Truck,
  TimerOff,
  Minus,
  Plus,
  Check,
  Ban,
  ShoppingBag,
  Bookmark,
  BookmarkCheck,
} from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { useApp } from '@/lib/store';
import { finalPrice } from '@/lib/calc';
import { getFirstImageUrl, getProductBasePrice, formatCurrency } from '@/utils/product';
import type { ID, Product } from '@/types/products';

/* ══════════════════════════════════════════════════════════════════
   QUICK VIEW BOTTOM SHEET
══════════════════════════════════════════════════════════════════ */
export function QuickViewSheet({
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
export function SavedDrawer({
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
