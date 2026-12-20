// src/app/(storefront)/baskets/[slug]/BasketDetailClient.tsx
'use client';

import { useState, useMemo, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from '@/lib/motion';
import {
  ShoppingCart, Heart, Share2, Check, Truck,
  Shield, Leaf, Gift, ChevronLeft, Plus, Minus,
  Info, Award, Clock, Sparkles, TrendingUp, SlidersHorizontal,
  Mountain, CheckCircle2, Box, ArrowRight, Package, Star, Scale
} from 'lucide-react';
import Image from '@/components/StorefrontImage';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { recordBasketEvent } from '@/lib/activity/basket-events';
import { RealActivityBadge } from '@/components/activity/StorefrontActivity';
import type { Basket } from '@/types/basket';
import type { Product } from '@/types/products';
import { Button } from '@/components/atoms/button';
import { toast } from 'react-hot-toast';
import { useBasketStore } from '@/stores/basketStore';
import { formatCurrency } from '@/utils/product';
import { useCustomizeCatalogBasket } from '@/hooks/useCustomizeCatalogBasket';
import { basketVariantRows } from '@/lib/commerce/basket-builder-draft';
import { basketComposition } from '@/lib/commerce/basket-composition';
import { basketOffer } from '@/lib/commerce/basket-offer';

interface BasketDetailClientProps {
  basket: Basket;
  initialVariantId?: string;
  initialProducts: Product[];
}

export default function BasketDetailClient({ basket, initialVariantId, initialProducts }: BasketDetailClientProps) {
  const activityPath = usePathname();
  useEffect(() => {
    const timer = setTimeout(() => {
      recordBasketEvent(basket.id, 'view');
      try {
        const raw = localStorage.getItem('recent-baskets');
        const prev: string[] = raw ? JSON.parse(raw) : [];
        const next = [basket.id, ...prev.filter((x) => x !== basket.id)].slice(0, 8);
        localStorage.setItem('recent-baskets', JSON.stringify(next));
      } catch {}
    }, 250);
    return () => clearTimeout(timer);
  }, [basket.id]);
  const router = useRouter();
  const addItem = useBasketStore((state) => state.addItem);
  const { customize, pendingBasketId } = useCustomizeCatalogBasket();

  const [selection, setSelection] = useState<{ basketId: string; id?: string }>({ basketId: basket.id, id: basket.variants?.some(variant => variant.id === initialVariantId) ? initialVariantId : undefined });
  const offer = basketOffer(basket, selection.basketId === basket.id ? selection.id : undefined);
  const selectedVariant = offer.variant;
  const [quantity, setQuantity] = useState(1);
  const [isLiked, setIsLiked] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const finalPrice = offer.price;
  const originalPrice = offer.originalPrice;
  const discount = offer.discountPercent;
  const maximumQuantity = Math.min(100, offer.stock);
  useEffect(() => { setQuantity(1); }, [basket.id, selectedVariant?.id]);
  useEffect(() => { setQuantity(q => Math.max(1, Math.min(q, maximumQuantity))); }, [maximumQuantity]);

  // Səbətə at
  const handleAddToCart = () => {
    if (!selectedVariant) {
      toast.error('Zəhmət olmasa bir paket variantı seçin');
      return;
    }

    if (!offer.available) {
      toast.error('Bu variant anbarda tükənib');
      return;
    }

    const existingQuantity = useBasketStore.getState().items.filter(item => item.basketId === basket.id && item.variantId === selectedVariant.id).reduce((sum, item) => sum + item.quantity, 0);
    if (existingQuantity + quantity > maximumQuantity) {
      toast.error(`Bu paketdən cəmi ${maximumQuantity} ədəd sifariş etmək olar. Səbətinizdə ${existingQuantity} ədəd var.`);
      return;
    }
    addItem({
      basketId: basket.id,
      variantId: selectedVariant.id,
      basketName: basket.name,
      variantName: selectedVariant.variant,
      price: finalPrice,
      originalPrice: originalPrice || undefined,
      quantity,
      image: basket.media?.[0]?.url || '/placeholder.jpg',
      stock: selectedVariant.stock,
      contents: selectedVariant.contents?.map((c) => (typeof c === 'string' ? c : c.content)) || [],
      extras: selectedVariant.extras?.map((e) => (typeof e === 'string' ? e : e.extra)) || [],
    });

    toast.success(`${basket.name} (${selectedVariant.variant}) səbətinizə əlavə edildi! 🧺`);
  };

  // Bu səbətin tərkibini fərdi konstruktora köçür
  const hasComposition = basketVariantRows(basket, selectedVariant?.id).length > 0;
  const handleCustomizeThis = () => void customize(basket, selectedVariant?.id);

  const handleShare = async () => {
    const url = new URL(window.location.href);
    if (selectedVariant) url.searchParams.set('variant', selectedVariant.id);
    try {
      if (navigator.share) {
        await navigator.share({
          title: basket.name,
          text: basket.tagline || basket.description,
          url: url.href,
        });
      } else {
        await navigator.clipboard.writeText(url.href);
        toast.success('Səbət linki kopyalandı.');
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        toast.error('Səbət linkini paylaşmaq mümkün olmadı.');
      }
    }
  };

  const isOutOfStock = !offer.available;
  const compositionItems = useMemo(
    () => basketComposition(basket, selectedVariant?.id, initialProducts),
    [basket, selectedVariant?.id, initialProducts],
  );
  const compositionTotalQty = compositionItems.reduce((sum, item) => sum + item.qty, 0);

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-slate-900 pb-28">

      {/* ── Üst Naviqasiya Barı ── */}
      <div className="sticky top-0 z-40 bg-[#FAF7F2]/90 backdrop-blur-md border-b border-[#E8E1D5]">
        <div className="max-w-7xl mx-auto px-4 py-3.5 flex items-center justify-between">
          <Link
            href="/baskets"
            className="flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-emerald-800 transition"
          >
            <ChevronLeft className="w-4 h-4" /> Bütün Kənd Səbətləri
          </Link>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsLiked(!isLiked)}
              className={`p-2 rounded-full border transition ${
                isLiked
                  ? 'bg-rose-50 border-rose-200 text-rose-600'
                  : 'bg-store-surface border-[#E8E1D5] text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
            </button>
            <button
              onClick={handleShare}
              className="p-2 rounded-full bg-store-surface border border-[#E8E1D5] text-slate-600 hover:bg-slate-50 transition"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">

          {/* ── SOL QAT: Səbətin Şəkilləri və Həsir Görünüşü (5 Sütun) ── */}
          <div className="lg:col-span-5 space-y-4">
            <div className="relative aspect-square rounded-[2.5rem] overflow-hidden bg-[#F3EDE2] border-2 border-[#E5DAC8] shadow-xl">
              <Image
                src={basket.media?.[currentImageIndex]?.url || '/placeholder.jpg'}
                alt={basket.name}
                fill
                priority
                className="object-cover transition-transform duration-700 hover:scale-105"
                sizes="(max-width: 1024px) 100vw, 40vw"
              />

              {/* Badges */}
              <div className="absolute top-4 left-4 flex flex-col gap-1.5 z-10">
                {discount > 0 && (
                  <span className="bg-rose-600 text-white text-xs font-black px-3 py-1 rounded-full shadow-lg">
                    -{discount}%
                  </span>
                )}
                {basket.bestseller && (
                  <span className="bg-amber-500 text-slate-950 text-xs font-black px-3 py-1 rounded-full shadow-lg flex items-center gap-1">
                    <Award className="w-3.5 h-3.5" /> Bestseller
                  </span>
                )}
              </div>

              {basket.origin && (
                <div className="absolute bottom-4 right-4 bg-slate-950/70 backdrop-blur-md text-white text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1 shadow-md">
                  <Mountain className="w-3.5 h-3.5 text-emerald-400" /> {basket.origin}
                </div>
              )}
            </div>

            {/* Şəkil Qalereyası */}
            {basket.media && basket.media.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {basket.media.map((m, idx) => (
                  <button
                    key={m.id || idx}
                    onClick={() => setCurrentImageIndex(idx)}
                    className={`relative w-20 h-20 rounded-2xl overflow-hidden border-2 transition shrink-0 ${
                      currentImageIndex === idx ? 'border-emerald-600 scale-105 shadow-md' : 'border-[#E8E1D5] opacity-70'
                    }`}
                  >
                    <Image src={m.url} alt="" fill className="object-cover" />
                  </button>
                ))}
              </div>
            )}

            {/* Fərdiləşdirmə Baneri */}
            <div className="rounded-3xl bg-gradient-to-br from-amber-100/80 via-[#FFF9EE] to-amber-50 p-5 border border-amber-200/80 space-y-3">
              <div className="flex items-center gap-2 text-amber-900 font-black text-sm">
                <SlidersHorizontal className="w-4 h-4 text-amber-700" /> Tərkibi dəyişmək istəyirsiniz?
              </div>
              <p className="text-xs text-amber-950 leading-relaxed">
                {hasComposition ? 'Seçdiyiniz variantın məhsullarını öz səbətinizə köçürüb tərkibi dəyişin.' : 'Bu variant üçün fərdiləşdirilə bilən məhsul siyahısı yoxdur.'}
              </p>
              <button
                onClick={handleCustomizeThis}
                disabled={!hasComposition || !!pendingBasketId}
                aria-busy={pendingBasketId === basket.id}
                className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-md shadow-amber-500/20"
              >
                {pendingBasketId ? 'Tərkib yoxlanılır…' : 'Bu səbəti fərdiləşdir'} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* ── SAĞ QAT: Qiymət, Paket Variantları və Tərkib (7 Sütun) ── */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100/80 text-emerald-800 text-xs font-black uppercase tracking-wider mb-2">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                {basket.type.toUpperCase()} KƏND SƏBƏTİ
              </div>
              <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight">
                {basket.name}
              </h1>
              <div className="mt-4 flex flex-wrap gap-2"><RealActivityBadge scope="baskets" path={activityPath}/><RealActivityBadge scope="baskets" path={activityPath} kind="orders"/></div>
              {basket.tagline && (
                <p className="text-sm font-semibold text-emerald-800 mt-1">{basket.tagline}</p>
              )}
            </div>

            {/* Qiymət Bloku */}
            <div className="flex items-baseline gap-3 p-4 rounded-3xl bg-[#EFE9DC]/70 border border-[#E0D5C3]">
              <span className="text-3xl sm:text-4xl font-black text-emerald-900">
                {(finalPrice * quantity).toFixed(2)} AZN
              </span>
              {originalPrice && (
                <span className="text-lg text-slate-400 line-through font-bold">
                  {(originalPrice * quantity).toFixed(2)} AZN
                </span>
              )}
              {discount > 0 && (
                <span className="bg-rose-500 text-white text-xs font-black px-2.5 py-0.5 rounded-full ml-auto">
                  -{discount}% Qənaət
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {basket.description}
            </p>

            {/* Paket Seçimi (Econom / Standard / Premium) */}
            {basket.variants && basket.variants.length > 0 && (
              <div className="space-y-3">
                <label className="text-xs font-black uppercase text-slate-500 tracking-wider block">
                  Paket Dərəcəsini Seçin:
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {basket.variants.map((v) => {
                    const isSelected = selectedVariant?.id === v.id;
                    const vStock = Number(v.stock || 0);
                    return (
                      <button
                        key={v.id}
                        type="button" aria-pressed={isSelected}
                        onClick={() => setSelection({ basketId: basket.id, id: v.id })}
                        className={`p-3.5 rounded-2xl border-2 transition-all flex flex-col justify-between text-left ${
                          isSelected
                            ? 'border-emerald-600 bg-store-surface shadow-md ring-2 ring-emerald-500/10'
                            : 'border-[#E0D5C3] bg-white/60 hover:bg-store-surface text-slate-600'
                        }`}
                      >
                        <div>
                          <span className="text-xs font-black uppercase block tracking-wider text-slate-800">
                            {v.variant}
                          </span>
                          <span className="text-sm font-extrabold text-emerald-700 mt-0.5 block">
                            {parseFloat(String(v.price)).toFixed(2)} ₼
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 mt-2 block">
                          {vStock > 0 ? `Qalıq: ${vStock}` : 'Tükənib'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Say və Səbətə At */}
            <div className="flex items-center gap-3 pt-2">
              <div className="flex items-center bg-store-surface rounded-2xl border border-[#E0D5C3] p-1 shrink-0">
                <button
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-10 h-10 rounded-xl hover:bg-slate-100 flex items-center justify-center font-black text-slate-700"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center font-black text-sm">{quantity}</span>
                <button
                  disabled={isOutOfStock || quantity >= maximumQuantity} aria-label="Miqdarı artır"
                  onClick={() => setQuantity((q) => Math.min(maximumQuantity, q + 1))}
                  className="w-10 h-10 rounded-xl hover:bg-slate-100 flex items-center justify-center font-black text-slate-700"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                onClick={handleAddToCart}
                disabled={isOutOfStock}
                className="flex-1 py-4 px-6 storefront-buy-button font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-xl shadow-emerald-700/20 disabled:opacity-40"
              >
                <ShoppingCart className="w-4 h-4" />
                {isOutOfStock ? 'Bu Paket Tükənib' : 'Səbətə Əlavə Et'}
              </button>
            </div>

            {/* ── TƏRKİB: Real məhsul kartları (admin sıralaması ilə) ── */}
            {compositionItems.length > 0 && (
              <div className="rounded-3xl bg-store-surface border border-[#E5DAC8] shadow-sm overflow-hidden">
                <div className="px-5 pt-5 pb-3 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black uppercase text-slate-900 tracking-wider flex items-center gap-2">
                      <Box className="w-4 h-4 text-emerald-700" /> Səbətin İçində Nə Var?
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {compositionItems.length} məhsul seçimi · cəmi {compositionTotalQty} ədəd
                    </p>
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700 bg-emerald-50 border border-store-line px-2.5 py-1 rounded-full">
                    Admin təsdiqləyib ✓
                  </span>
                </div>
                <div className="px-5 pb-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {compositionItems.map((item, idx) => (
                    <motion.div
                      key={item.key}
                      initial={{ opacity: 0, y: 14 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, margin: '-40px' }}
                      transition={{ duration: 0.35, delay: Math.min(idx * 0.05, 0.4), ease: 'easeOut' }}
                      className="group relative rounded-2xl border border-[#EBE3D5] bg-[#FAF8F5] overflow-hidden hover:border-emerald-300 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300"
                    >
                      <div className="relative aspect-[4/3] bg-[#F3EDE2] overflow-hidden">
                        <Image
                          src={item.image || '/placeholder.jpg'}
                          alt={item.name}
                          fill
                          className="object-cover transition-transform duration-500 group-hover:scale-110"
                          sizes="(max-width: 640px) 50vw, 25vw"
                        />
                        <span className="absolute top-2 left-2 bg-slate-950/80 backdrop-blur-sm text-white text-[10px] font-black px-2 py-1 rounded-full flex items-center gap-1">
                          <Package className="w-3 h-3" /> ×{item.qty}
                        </span>
                        {item.highlight && (
                          <span className="absolute top-2 right-2 bg-amber-400 text-amber-950 text-[9px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 shadow-md z-10">
                            <Star className="w-2.5 h-2.5 fill-current" /> Ulduz
                          </span>
                        )}
                        {item.origin && (
                          <span className="absolute bottom-2 left-2 bg-store-surface/90 backdrop-blur-sm text-[9px] font-black text-emerald-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                            <Mountain className="w-2.5 h-2.5" /> {item.origin}
                          </span>
                        )}
                      </div>
                      <div className="p-2.5">
                        <p className="text-[11px] font-black text-slate-900 leading-tight line-clamp-2 min-h-[2rem]">{item.name}</p>
                        <div className="mt-1 flex items-center justify-between gap-1">
                          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wide truncate">
                            {[item.variantName, item.unit].filter(Boolean).join(' · ')}
                          </span>
                          <span className="text-[10px] font-black text-emerald-800 shrink-0">
                            {item.lineTotal === null ? '—' : `${item.lineTotal.toFixed(2)} ₼`}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
                {/* Qiymət müqayisəsi: pərakəndə vs paket — real biznes hesablaması */}
                {(() => {
                  if (compositionItems.some(item => item.lineTotal === null)) return null;
                  const retailSum = compositionItems.reduce((sum, item) => sum + (item.lineTotal ?? 0), 0);
                  const packagePrice = offer.price;
                  const savings = Math.round((retailSum - packagePrice) * 100) / 100;
                  if (retailSum <= 0 || savings <= 0.01) return null;
                  const pct = Math.round((savings / retailSum) * 100);
                  return (
                    <div className="mx-5 mb-5 rounded-2xl bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-700 px-4 py-3.5 text-white shadow-lg shadow-emerald-900/20">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-[11px] font-bold text-store-on-dark">
                          <Scale className="w-4 h-4 text-amber-300" /> Pərakəndə qiymətləndirmə
                        </div>
                        <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-amber-950">
                          {pct}% QƏNAƏT
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-3 items-center gap-2 text-center">
                        <div>
                          <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-200/80">Ayrı-ayrı</p>
                          <p className="text-sm font-black line-through decoration-rose-300/70">{retailSum.toFixed(2)} ₼</p>
                        </div>
                        <ArrowRight className="mx-auto h-4 w-4 text-amber-300" />
                        <div>
                          <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-200/80">Hazır paket</p>
                          <p className="text-lg font-black text-amber-300">{packagePrice.toFixed(2)} ₼</p>
                        </div>
                      </div>
                      <p className="mt-2 text-center text-[10px] font-bold text-emerald-100/90">
                        Bu paketlə bir süfrədə <b className="text-amber-300">{savings.toFixed(2)} ₼</b> qənaət edirsiniz
                      </p>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Səbət Tərkib Məhsulları (sərbəst mətn detalları) */}
            {selectedVariant?.contents && selectedVariant.contents.length > 0 && (
              <div className="p-5 rounded-3xl bg-[#F6F1E7] border border-[#E5DAC8] space-y-3">
                <h3 className="text-xs font-black uppercase text-slate-800 tracking-wider flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" /> Çatdırılma detalları
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
                  {selectedVariant.contents.map((c, idx) => (
                    <div key={idx} className="flex items-center gap-2 p-2 bg-white/80 rounded-xl border border-[#EDE4D3]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="font-semibold">{typeof c === 'string' ? c : c.content}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Bonuslar / Hədiyyələr */}
            {selectedVariant?.extras && selectedVariant.extras.length > 0 && (
              <div className="p-4 rounded-3xl bg-amber-50/80 border border-amber-200/70 space-y-2 text-xs">
                <h4 className="font-black text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Gift className="w-4 h-4 text-amber-700" /> Səbətin Özəl Bonusları
                </h4>
                <div className="flex flex-wrap gap-2">
                  {selectedVariant.extras.map((e, idx) => (
                    <span key={idx} className="px-3 py-1 bg-store-surface border border-amber-200 text-amber-900 rounded-xl font-bold">
                      🎁 {typeof e === 'string' ? e : e.extra}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Güvən Göstəriciləri */}
            <div className="grid grid-cols-3 gap-2.5 pt-2">
              {[
                { icon: Truck, title: '24-48 Saat', sub: 'Ünvana çatdırılma' },
                { icon: Shield, title: 'Laboratoriya', sub: 'Təmiz kənd məhsulu' },
                { icon: Leaf, title: 'Gədəbəy', sub: '2200m dağ bərəkəti' },
              ].map((item, i) => (
                <div key={i} className="p-3 bg-white/70 rounded-2xl border border-[#E5DAC8] text-center">
                  <item.icon className="w-4 h-4 mx-auto text-emerald-700 mb-1" />
                  <p className="text-[11px] font-black text-slate-900">{item.title}</p>
                  <p className="text-[9px] text-slate-500">{item.sub}</p>
                </div>
              ))}
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}