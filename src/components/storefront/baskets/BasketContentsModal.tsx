'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from '@/lib/motion';
import { ArrowRight, Award, Box, Check, Gift, MapPin, Package, Star, X } from 'lucide-react';
import Link from 'next/link';
import Image from '@/components/StorefrontImage';
import { basketOffer } from '@/lib/commerce/basket-offer';
import { basketComposition, basketTextContents } from '@/lib/commerce/basket-composition';
import { formatAzeriMoney } from '@/lib/format-money';
import { resolveImageUrl } from '@/utils/product';
import type { Basket } from '@/types/basket';
import type { Product } from '@/lib/store';

const EASE = [0.32, 0.72, 0, 1] as const;

function VariantPill({
  active, label, price, onClick,
}: { active: boolean; label: string; price: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`relative flex-1 rounded-2xl border-2 px-3 py-2.5 text-center transition-all duration-200 ${
        active
          ? 'border-emerald-800 bg-emerald-900 text-white shadow-lg shadow-emerald-900/25'
          : 'border-[#D4C3A3] bg-[#FAF7F2] text-slate-700 hover:border-emerald-700/50 hover:bg-white'
      }`}
    >
      <span className="block text-[11px] font-black uppercase tracking-wide">{label}</span>
      <span className={`block text-sm font-black tabular-nums ${active ? 'text-amber-300' : 'text-emerald-800'}`}>
        {formatAzeriMoney(price)}
      </span>
    </button>
  );
}

export function BasketContentsModal({
  basket,
  products,
  onClose,
  onCustomize,
  customizing = false,
  initialVariantId,
}: {
  basket: Basket | null;
  products: readonly Product[];
  onClose: () => void;
  onCustomize?: (basket: Basket, variantId?: string) => Promise<boolean>;
  customizing?: boolean;
  initialVariantId?: string;
}) {
  const [selectedVariant, setSelectedVariant] = useState<string | undefined>(undefined);

  // Səbət dəyişəndə variant seçimini sıfırla
  const basketId = basket?.id;
  const [prevBasketId, setPrevBasketId] = useState(basketId);
  if (prevBasketId !== basketId) {
    setPrevBasketId(basketId);
    setSelectedVariant(undefined);
  }

  const offer = useMemo(
    () => (basket ? basketOffer(basket, selectedVariant ?? initialVariantId) : null),
    [basket, selectedVariant, initialVariantId],
  );
  const variantId = offer?.variant?.id;
  const rows = useMemo(
    () => (basket ? basketComposition(basket, variantId, products) : []),
    [basket, variantId, products],
  );
  const textContents = useMemo(
    () => (basket ? basketTextContents(basket, variantId) : []),
    [basket, variantId],
  );
  const extras = useMemo(() => {
    const variant = basket?.variants?.find(v => v.id === variantId);
    return (variant?.extras ?? []).map(item => (typeof item === 'string' ? item : item?.extra ?? '').trim()).filter(Boolean);
  }, [basket, variantId]);

  const imageUrl = resolveImageUrl(basket?.media?.[0], '');
  const totalItems = rows.reduce((sum, r) => sum + r.qty, 0);

  return (
    <AnimatePresence>
      {basket && offer && (
        <div
          className="fixed inset-0 z-[70] overflow-y-auto bg-[#0B1F14]/70 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-5"
          onClick={onClose}
          role="presentation"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`${basket.name} — tərkib`}
            initial={{ opacity: 0, y: 60, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.98 }}
            transition={{ duration: 0.32, ease: EASE }}
            className="relative w-full sm:max-w-3xl bg-[#FAF7F2] rounded-t-[2rem] sm:rounded-[2.5rem] shadow-2xl max-h-[92vh] overflow-hidden flex flex-col border border-[#D4C3A3]"
            onClick={e => e.stopPropagation()}
          >
            {/* ── Hero header ── */}
            <div className="relative shrink-0">
              <div className="relative h-44 sm:h-52 overflow-hidden bg-[#EFE8DA]" style={{ backgroundImage: 'radial-gradient(circle at 30% 20%, rgba(244,213,149,.35), transparent 60%)' }}>
                {imageUrl && (
                  <Image src={imageUrl} alt={basket.name} fill className="object-cover" sizes="(max-width: 640px) 100vw, 768px" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F14]/85 via-[#0B1F14]/25 to-transparent" />
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Bağla"
                  className="absolute top-3 right-3 z-10 w-10 h-10 rounded-full bg-white/90 backdrop-blur text-slate-800 flex items-center justify-center shadow-lg hover:bg-white transition"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="absolute bottom-3 left-5 right-5 text-white">
                  <p className="text-[10px] font-black uppercase tracking-[.18em] text-amber-300 flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5" /> Səbətin tam tərkibi
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-black leading-tight drop-shadow">{basket.name}</h2>
                </div>
              </div>
            </div>

            {/* ── Body ── */}
            <div className="grow overflow-y-auto px-5 sm:px-7 py-5 space-y-5">
              {/* Variant seçimi */}
              {basket.variants && basket.variants.length > 1 && (
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">Paket ölçüsü</p>
                  <div className="flex gap-2">
                    {basket.variants.map(v => (
                      <VariantPill
                        key={v.id}
                        active={variantId === v.id}
                        label={v.variant}
                        price={Number(v.price) || 0}
                        onClick={() => setSelectedVariant(v.id)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Meta */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-bold text-slate-600">
                {basket.origin && <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-emerald-700" />{basket.origin}</span>}
                <span className="inline-flex items-center gap-1"><Box className="w-3.5 h-3.5 text-emerald-700" />{rows.length} növ · {totalItems} ədəd</span>
                {basket.averageRating && Number(basket.averageRating) > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-600">
                    <Star className="w-3.5 h-3.5 fill-current" />{Number(basket.averageRating).toFixed(1)}
                  </span>
                )}
              </div>

              {/* Məhsul sətirləri — şəkillərlə */}
              {rows.length > 0 ? (
                <ul className="space-y-2.5">
                  {rows.map((row, i) => (
                    <motion.li
                      key={row.key}
                      initial={{ opacity: 0, x: -14 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.05 + i * 0.05, duration: 0.3, ease: EASE }}
                      className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/80 border border-[#E3D7C3] hover:border-emerald-700/40 hover:shadow-md transition-all"
                    >
                      <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-[#EFE8DA] shrink-0">
                        {row.image ? (
                          <Image src={row.image} alt={row.name} fill className="object-cover" sizes="64px" />
                        ) : (
                          <div className="w-full h-full grid place-items-center text-emerald-800"><Box className="w-6 h-6" /></div>
                        )}
                        <span className="absolute bottom-1 left-1 bg-[#0B1F14]/85 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full tabular-nums">
                          ×{row.qty}
                        </span>
                        {row.highlight && (
                          <span className="absolute top-1 right-1 bg-amber-400 text-amber-950 rounded-full p-1 shadow" title="Ulduz məhsul">
                            <Star className="w-2.5 h-2.5 fill-current" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-black text-slate-900 leading-tight truncate">{row.name}</p>
                        <p className="text-[10px] font-bold text-slate-500 mt-0.5 truncate">
                          {row.origin || 'Yaylaq'}{row.stock != null ? ` · stok ${row.stock}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-black text-emerald-800 tabular-nums">{row.lineTotal === null ? '—' : formatAzeriMoney(row.lineTotal)}</p>
                        {row.qty > 1 && row.unitPrice !== null && row.unitPrice > 0 && (
                          <p className="text-[9px] font-bold text-slate-400 tabular-nums">{formatAzeriMoney(row.unitPrice)} / {row.unit || 'əd'}</p>
                        )}
                      </div>
                    </motion.li>
                  ))}
                </ul>
              ) : textContents.length > 0 ? (
                <ul className="flex flex-wrap gap-2">
                  {textContents.map((c, i) => (
                    <motion.li
                      key={c}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: i * 0.04 }}
                      className="px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900"
                    >
                      {c}
                    </motion.li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500 font-semibold py-4 text-center">Bu paket üçün ətraflı tərkib göstərilmir.</p>
              )}

              {/* Extras */}
              {extras.length > 0 && (
                <div className="rounded-2xl border border-dashed border-amber-400/60 bg-amber-50/70 p-3.5">
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-800 mb-2 flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5" /> Bonus əlavə
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {extras.map(e => (
                      <span key={e} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-amber-200 text-[11px] font-bold text-amber-900">
                        <Check className="w-3 h-3 text-emerald-600" />{e}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Qiymət xülasəsi */}
              <div className="rounded-2xl bg-[#0B1F14] text-white p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-white/50">Cəm</p>
                  <p className="text-2xl font-black tabular-nums text-amber-300">{formatAzeriMoney(offer.price)}</p>
                  {offer.originalPrice != null && offer.originalPrice > offer.price && (
                    <p className="text-xs text-white/50 line-through tabular-nums">{formatAzeriMoney(offer.originalPrice)}</p>
                  )}
                </div>
                {offer.discountPercent > 0 && (
                  <span className="px-3 py-1.5 rounded-full bg-amber-400 text-amber-950 text-xs font-black">−{offer.discountPercent}%</span>
                )}
                {basket.bestseller && (
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 text-amber-300 text-xs font-black">
                    <Award className="w-3.5 h-3.5" /> Bestseller
                  </span>
                )}
              </div>
            </div>

            {/* ── Footer actions ── */}
            <div className="shrink-0 border-t border-[#E3D7C3] bg-[#F4EDDF]/80 px-5 sm:px-7 py-4 flex flex-col sm:flex-row gap-2.5">
              <Link
                href={`/baskets/${encodeURIComponent(basket.slug || basket.id)}${variantId ? `?${new URLSearchParams({ variant: variantId })}` : ''}`}
                className="flex-1 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-emerald-800 bg-white text-emerald-900 text-sm font-black hover:bg-emerald-50 transition"
              >
                Ətraflı səhifə <ArrowRight className="w-4 h-4" />
              </Link>
              {onCustomize ? (
                <button
                  type="button"
                  disabled={customizing || !variantId || rows.length === 0}
                  aria-busy={customizing}
                  onClick={() => void onCustomize(basket, variantId).then(imported => { if (imported) onClose(); })}
                  className="flex-1 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-900 text-white text-sm font-black shadow-lg hover:bg-emerald-800 transition disabled:opacity-60"
                >
                  {customizing ? 'Tərkib yoxlanılır…' : 'Fərdiləşdir'} <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <Link
                  href="/baskets/build"
                  className="flex-1 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-900 text-white text-sm font-black shadow-lg hover:bg-emerald-800 transition"
                >
                  {customizing ? 'Tərkib yoxlanılır…' : 'Fərdiləşdir'} <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
