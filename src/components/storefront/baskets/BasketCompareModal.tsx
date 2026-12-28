'use client';

import { useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from '@/lib/motion';
import { Award, BadgePercent, Boxes, ChevronRight, Crown, Scale, X } from 'lucide-react';
import Link from 'next/link';
import Image from '@/components/StorefrontImage';
import { basketOffer } from '@/lib/commerce/basket-offer';
import { basketComposition } from '@/lib/commerce/basket-composition';
import { formatAzeriMoney } from '@/lib/format-money';
import { resolveImageUrl } from '@/utils/product';
import type { Basket } from '@/types/basket';
import type { Product } from '@/lib/store';

const EASE = [0.32, 0.72, 0, 1] as const;

type HighlightKind = 'cheap' | 'rich' | 'deal';

interface Column {
  basket: Basket;
  price: number;
  originalPrice: number | null;
  discountPercent: number;
  stock: number;
  image: string;
  rows: ReturnType<typeof basketComposition>;
  itemCount: number;
  avgPrice: number;
}

function buildColumns(baskets: Basket[], products: readonly Product[]): Column[] {
  return baskets.map(basket => {
    const offer = basketOffer(basket);
    const variantId = offer.variant?.id;
    const rows = basketComposition(basket, variantId, products);
    const itemCount = rows.reduce((s, r) => s + r.qty, 0);
    const price = offer.price;
    return {
      basket,
      price,
      originalPrice: offer.originalPrice,
      discountPercent: offer.discountPercent,
      stock: offer.stock,
      image: resolveImageUrl(basket.media?.[0], ''),
      rows,
      itemCount,
      avgPrice: itemCount > 0 ? price / itemCount : price,
    };
  });
}

/** Hər sütun üçün "ən yaxşı" nişanları — real datadan hesablanır. */
function computeHighlights(cols: Column[]): Map<string, HighlightKind[]> {
  const map = new Map<string, HighlightKind[]>();
  if (!cols.length) return map;
  const push = (id: string, kind: HighlightKind) => {
    map.set(id, [...(map.get(id) ?? []), kind]);
  };
  const minPrice = Math.min(...cols.map(c => c.price));
  const maxItems = Math.max(...cols.map(c => c.itemCount));
  const maxDiscount = Math.max(...cols.map(c => c.discountPercent));
  const uniqueWinner = (value: number, values: number[]) => values.filter(v => v === value).length === 1;
  for (const c of cols) {
    const prices = cols.map(o => o.price);
    const items = cols.map(o => o.itemCount);
    const discounts = cols.map(o => o.discountPercent);
    if (c.price === minPrice && cols.length > 1 && uniqueWinner(c.price, prices)) push(c.basket.id, 'cheap');
    if (c.itemCount === maxItems && maxItems > 0 && uniqueWinner(c.itemCount, items)) push(c.basket.id, 'rich');
    if (c.discountPercent === maxDiscount && maxDiscount > 0 && uniqueWinner(c.discountPercent, discounts)) push(c.basket.id, 'deal');
  }
  return map;
}

const HIGHLIGHT_META: Record<HighlightKind, { label: string; icon: typeof Crown; cls: string }> = {
  cheap: { label: 'Ən sərfəli', icon: BadgePercent, cls: 'bg-emerald-600 text-white' },
  rich: { label: 'Ən zəngin tərkib', icon: Boxes, cls: 'bg-[#0B1F14] text-amber-300' },
  deal: { label: 'Ən böyük endirim', icon: Award, cls: 'bg-amber-500 text-amber-950' },
};

export function BasketCompareModal({
  baskets,
  products,
  selectedIds,
  onClose,
  onToggle,
}: {
  baskets: Basket[];
  products: readonly Product[];
  selectedIds: string[];
  onClose: () => void;
  onToggle: (id: string) => void;
}) {
  const open = selectedIds.length > 0;
  const columns = useMemo(
    () => buildColumns(baskets.filter(b => selectedIds.includes(b.id)), products),
    [baskets, selectedIds, products],
  );
  const highlights = useMemo(() => computeHighlights(columns), [columns]);

  // ESC + scroll lock
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[70] overflow-y-auto bg-[#0B1F14]/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-5"
          onClick={onClose}
          role="presentation"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Səbət müqayisəsi"
            initial={{ opacity: 0, y: 60, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.98 }}
            transition={{ duration: 0.32, ease: EASE }}
            className="relative w-full sm:max-w-5xl bg-[#FAF7F2] rounded-t-[2rem] sm:rounded-[2.5rem] shadow-2xl max-h-[92vh] overflow-hidden flex flex-col border border-[#D4C3A3]"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="shrink-0 px-5 sm:px-7 pt-5 pb-4 border-b border-[#E3D7C3] bg-gradient-to-b from-[#F4EDDF] to-[#FAF7F2]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[.18em] text-emerald-800 flex items-center gap-1.5">
                    <Scale className="w-3.5 h-3.5" /> Expert müqayisə
                  </p>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-950 mt-1">Səbətləri yan-yana yoxlayın</h2>
                  <p className="text-xs text-slate-500 font-semibold mt-0.5">Maksimum 3 səbət · nişanlar real datadan hesablanır</p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Müqayisəni bağla"
                  className="w-10 h-10 rounded-full bg-white border border-[#D4C3A3] text-slate-700 flex items-center justify-center shadow-sm hover:bg-slate-50 transition shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Columns */}
            <div className="grow overflow-y-auto px-5 sm:px-7 py-5">
              <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-3 sm:overflow-visible">
                {columns.map((col, idx) => {
                  const kinds = highlights.get(col.basket.id) ?? [];
                  const slug = col.basket.slug || col.basket.id;
                  return (
                    <motion.article
                      key={col.basket.id}
                      initial={{ opacity: 0, y: 24 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.08, duration: 0.35, ease: EASE }}
                      className="relative shrink-0 w-[78vw] sm:w-auto snap-center rounded-3xl border-2 border-[#D4C3A3] bg-white/70 overflow-hidden flex flex-col"
                    >
                      {/* Remove */}
                      <button
                        type="button"
                        onClick={() => onToggle(col.basket.id)}
                        aria-label={`${col.basket.name} müqayisədən çıxar`}
                        className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-[#0B1F14]/80 text-white flex items-center justify-center hover:bg-rose-600 transition"
                      >
                        <X className="w-4 h-4" />
                      </button>

                      {/* Image */}
                      <div className="relative h-32 bg-[#EFE8DA] overflow-hidden">
                        {col.image ? (
                          <Image src={col.image} alt={col.basket.name} fill className="object-cover" sizes="(max-width:640px) 78vw, 30vw" />
                        ) : (
                          <div className="w-full h-full grid place-items-center text-emerald-800"><Boxes className="w-10 h-10" /></div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" />
                        <div className="absolute bottom-2 left-3 right-3 flex flex-wrap gap-1.5">
                          {kinds.map(kind => {
                            const meta = HIGHLIGHT_META[kind];
                            const Icon = meta.icon;
                            return (
                              <span key={kind} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wide shadow ${meta.cls}`}>
                                <Icon className="w-3 h-3" />{meta.label}
                              </span>
                            );
                          })}
                          {col.basket.bestseller && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wide bg-amber-400 text-amber-950 shadow">
                              <Crown className="w-3 h-3" /> Hit
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Body */}
                      <div className="p-4 flex flex-col gap-3 grow">
                        <div>
                          <h3 className="text-base font-black text-slate-950 leading-tight pr-6">{col.basket.name}</h3>
                          {col.basket.tagline && <p className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider mt-0.5">{col.basket.tagline}</p>}
                        </div>

                        {/* Price */}
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl font-black text-emerald-900 tabular-nums">{formatAzeriMoney(col.price)}</span>
                          {col.originalPrice != null && col.originalPrice > col.price && (
                            <span className="text-xs text-slate-400 line-through tabular-nums">{formatAzeriMoney(col.originalPrice)}</span>
                          )}
                          {col.discountPercent > 0 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[10px] font-black">−{col.discountPercent}%</span>
                          )}
                        </div>

                        {/* Stats row */}
                        <div className="grid grid-cols-3 gap-1.5 text-center">
                          {[
                            { label: 'Məhsul', value: `${col.itemCount}` },
                            { label: 'Ədəd başına', value: col.itemCount > 0 ? formatAzeriMoney(col.avgPrice) : '—' },
                            { label: 'Stok', value: col.stock > 0 ? String(col.stock) : '—' },
                          ].map(s => (
                            <div key={s.label} className="rounded-xl bg-[#FAF7F2] border border-[#E3D7C3] px-1 py-1.5">
                              <p className="text-[8px] font-black uppercase tracking-wider text-slate-400">{s.label}</p>
                              <p className="text-[11px] font-black text-slate-800 tabular-nums truncate">{s.value}</p>
                            </div>
                          ))}
                        </div>

                        {/* Contents preview */}
                        {col.rows.length > 0 && (
                          <div>
                            <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1.5">Tərkibden nümunə</p>
                            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                              {col.rows.slice(0, 6).map(row => (
                                <div key={row.key} className="relative w-11 h-11 rounded-lg overflow-hidden bg-[#EFE8DA] border border-[#E3D7C3] shrink-0" title={`${row.name} ×${row.qty}`}>
                                  {row.image ? (
                                    <Image src={row.image} alt="" fill className="object-cover" sizes="44px" />
                                  ) : null}
                                  <span className="absolute bottom-0 right-0 bg-[#0B1F14]/85 text-white text-[8px] font-black px-1 rounded-tl">×{row.qty}</span>
                                </div>
                              ))}
                              {col.rows.length > 6 && (
                                <div className="w-11 h-11 rounded-lg bg-emerald-900 text-white grid place-items-center text-[10px] font-black shrink-0">
                                  +{col.rows.length - 6}
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="mt-auto pt-1">
                          <Link
                            href={`/baskets/${encodeURIComponent(slug)}`}
                            className="w-full inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-900 text-white text-xs font-black hover:bg-emerald-800 transition"
                          >
                            Ətraflı <ChevronRight className="w-4 h-4" />
                          </Link>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>

              {columns.length < 2 && (
                <p className="text-center text-xs text-slate-500 font-semibold py-6">
                  Müqayisə üçün ən azı 2 səbət seçin — kartlardakı <Scale className="w-3.5 h-3.5 inline text-amber-600" /> düyməsini basın.
                </p>
              )}
            </div>

            {/* Footer */}
            <div className="shrink-0 border-t border-[#E3D7C3] bg-[#F4EDDF]/80 px-5 sm:px-7 py-3.5 flex items-center justify-between gap-3">
              <p className="text-[10px] font-bold text-slate-500">Qiymətlər mövcud paket variantı üzrə · endirimlər dəqiq hesablanır</p>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-10 items-center gap-1.5 px-4 rounded-xl bg-[#0B1F14] text-white text-xs font-black hover:bg-emerald-900 transition"
              >
                Bağla <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
