"use client";

/**
 * Bu Gün Gələnlər — Premium Storefront
 * Instagram Stories + Luxury E-Commerce hybrid
 * Mobile-first, gesture-friendly, cinematic animations
 */

import { FreshTodayStoryBar } from '@/components/ui/molecules/FreshTodayStoryBar';
import { selectFreshArrivals } from '@/lib/commerce/fresh-arrivals';
import FreshReservations from '@/components/fresh-today/FreshReservations';
import { BasketIdeasCatalog } from '@/components/ui/organisms/BasketIdeasCatalog';
import { StoryViewer } from '@/components/fresh-today/FreshStoryViewer';
import { GridCard, FeedCard } from '@/components/fresh-today/FreshProductCards';
import { QuickViewSheet, SavedDrawer } from '@/components/fresh-today/FreshSheets';
import { todayLabel } from '@/components/fresh-today/fresh-today-utils';
import {
  useMemo, useState, useCallback, useRef, useEffect,
} from "react";
import {
  motion, AnimatePresence
} from "@/lib/motion";
import {
  Leaf,
  ShoppingBag,
  Heart,
  Clock,
  Calendar,
  Crown,
  Bell,
  ArrowRight,
  Bookmark,
} from "lucide-react";
import Link from "next/link";
import { useProgressiveStorefrontCatalog } from '@/hooks/useStorefrontCatalog';
import type { CatalogPagination } from '@/lib/data/catalog-client';
import type { Category } from '@/types/category';
import { useHydrated } from '@/hooks/useHydrated';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useCatalogStoreSync } from "@/hooks/useCatalogStoreSync";
import { productOffer } from '@/lib/commerce/product-offer';
import { finalPrice } from "@/lib/calc";
import {
  getFirstImageUrl,
  getProductBasePrice,
  formatCurrency,
} from "@/utils/product";
import type { ID, Product } from "@/types/products";
import './fresh-story.css';

/* ══════════════════════════════════════════════════════════════════
   TYPES & CONSTANTS
══════════════════════════════════════════════════════════════════ */
type ViewMode = "grid" | "feed";
type TabMode = "fresh" | "upcoming";

/* ══════════════════════════════════════════════════════════════════
   MAIN PAGE
══════════════════════════════════════════════════════════════════ */
export default function FreshTodayPage() {
  const hydrated = useHydrated();
  const { data: catalog, isFetching: catalogFetching, isError: catalogFailed, refetch: refetchCatalog } = useProgressiveStorefrontCatalog<{ products: Product[]; categories: Category[]; pagination?: CatalogPagination }>({ products: [], categories: [] });
  const products = useMemo(() => catalog?.products ?? [], [catalog?.products]);
  const categories = useMemo(() => catalog?.categories ?? [], [catalog?.categories]);
  useCatalogStoreSync('fresh-today', catalog?.products, { mode: 'upsert' });

  const [savedIds, setSavedIds] = useLocalStorage<ID[]>("ft-saved", []);
  const [seenStoryIds, setSeenStoryIds] = useLocalStorage<ID[]>("ft-seen", []);

  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [activeTab, setActiveTab] = useState<TabMode>("fresh");
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [visibleWindow, setVisibleWindow] = useState({ category: 'all', count: 16 });
  const visibleCount = visibleWindow.category === activeFilter ? visibleWindow.count : 16;

  const [storySession, setStorySession] = useState<{ products: Product[]; index: number } | null>(null);

  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [showSaved, setShowSaved] = useState(false);

  const [toast, setToast] = useState<{ msg: string; icon?: React.ReactNode } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const showToast = useCallback((msg: string, icon?: React.ReactNode) => {
    setToast({ msg, icon });
    // Ard-ardına toast-lar: köhnə timer yeni bildirişi vaxtından əvvəl
    // söndürməsin deyə hər çağırışda əvvəlki timer sıfırlanır.
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  /* Fresh products */
  const [referenceTime] = useState(Date.now);
  const freshProducts = useMemo(() => selectFreshArrivals(products, referenceTime), [products, referenceTime]);
  const arrivalsPreview = useMemo(() => freshProducts.slice(0, 8).map(product => {
    const offer = productOffer(product);
    return {
      id: product.id, productName: product.name, imageSrc: getFirstImageUrl(product),
      region: product.originRegion ?? undefined, viewed: seenStoryIds.includes(product.id),
      pricePerUnit: offer.price > 0 ? formatCurrency(offer.price) : undefined,
    };
  }), [freshProducts, seenStoryIds]);

  /* Upcoming products */
  const upcomingProducts = useMemo(() => {
    if (!products) return [];
    return products.filter(
      (p) => !p.archived && p.statusTags?.includes("upcoming")
    );
  }, [products]);

  /* Category filter */
  const freshCategories = useMemo(() => {
    const ids = new Set(freshProducts.map((p) => p.categoryId));
    return categories.filter((c) => ids.has(c.id));
  }, [freshProducts, categories]);

  const displayProducts = useMemo(() => {
    const list = activeTab === "fresh" ? freshProducts : upcomingProducts;
    if (activeFilter === "all") return list;
    const cat = categories.find((c) => c.slug === activeFilter || c.id === activeFilter);
    if (!cat) return list;
    return list.filter((p) => p.categoryId === cat.id);
  }, [activeTab, freshProducts, upcomingProducts, activeFilter, categories]);

  /* Actions */
  const handleSave = useCallback((id: ID) => {
    setSavedIds((prev) => {
      const has = prev.includes(id);
      showToast(has ? "Siyahıdan çıxarıldı" : "Saxlanıldı!", has ? undefined : <Heart className="w-3.5 h-3.5 fill-red-500 text-red-500" />);
      return has ? prev.filter((x) => x !== id) : [...prev, id];
    });
  }, [setSavedIds, showToast]);

  const handleShare = useCallback(async (product: Product) => {
    const basePrice = getProductBasePrice(product);
    const price = finalPrice(basePrice, product.discountType, product.discountValue);
    const url = `${window.location.origin}/products/${product.slug || product.id}`;
    const text = `🌿 *${product.name}*\n💰 ${formatCurrency(price)}\n\n📍 Yaylaq — Təzə kənd məhsulları\n\n🛒 Sifariş: ${url}`;
    try {
      if (navigator.share) {
        try {
          await navigator.share({ title: product.name, text, url });
          showToast("Paylaşıldı!");
        } catch (error) {
          // İstifadəçi paylaşma sheet-ini ləğv edibsə — səssiz keç.
          if ((error as DOMException)?.name !== 'AbortError') throw error;
        }
        return;
      }
      // Web Share API yoxdursa: linki həqiqətən clipboard-a yaz.
      await navigator.clipboard.writeText(`${product.name} — ${formatCurrency(price)}\n${url}`);
      showToast("Link kopyalandı!");
    } catch {
      // Clipboard icazəsi yoxdur → WhatsApp fallback.
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
    }
  }, [showToast]);

  const markStorySeen = useCallback((id: string) => {
    setSeenStoryIds(previous => previous.includes(id) ? previous : [...previous, id]);
  }, [setSeenStoryIds]);

  const openStory = (index: number) => {
    if (!freshProducts[index]) return;
    setStorySession({ products: freshProducts, index });
  };

  return (
    <div className="min-h-screen bg-store-canvas">

      {/* ── HEADER ── */}
      <div className="rounded-ui-lg border border-ui-line bg-ui-surface">

        {/* Luxury masthead */}
        <div className="px-4 pt-5 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-700">
                  {hydrated ? todayLabel() : "Bu gün"}
                </p>
              </div>
              <h1 className="mt-1.5 text-[26px] font-black leading-none tracking-tight text-slate-900">
                Bu Gün{' '}
                <span className="bg-gradient-to-r from-emerald-700 via-emerald-600 to-lime-500 bg-clip-text text-transparent">
                  Gələnlər
                </span>
              </h1>
              <p className="mt-1.5 text-[11px] font-medium text-slate-500">
                <span className="font-bold text-emerald-700">{freshProducts.length}</span> təzə seçim
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="font-bold text-amber-600">{upcomingProducts.length}</span> gözlənilir
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* View toggle */}
              <button
                onClick={() => setViewMode(viewMode === "grid" ? "feed" : "grid")}
                aria-label={viewMode === "grid" ? "Lent görünüşünə keç" : "Şəbəkə görünüşünə keç"}
                className="w-9 h-9 rounded-xl bg-white border border-slate-200
                  flex items-center justify-center shadow-sm active:scale-95 transition-all"
              >
              {viewMode === "grid" ? (
                <svg className="w-4 h-4 text-slate-600" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2.5">
                  <rect x="3" y="3" width="8" height="11" rx="2" />
                  <rect x="13" y="3" width="8" height="11" rx="2" />
                  <rect x="3" y="17" width="18" height="4" rx="2" />
                </svg>
              ) : (
                <svg className="w-4 h-4 text-slate-600" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2.5">
                  <rect x="3" y="3" width="8" height="8" rx="2" />
                  <rect x="13" y="3" width="8" height="8" rx="2" />
                  <rect x="3" y="13" width="8" height="8" rx="2" />
                  <rect x="13" y="13" width="8" height="8" rx="2" />
                </svg>
              )}
            </button>

            {/* Saved */}
            <motion.button
              whileTap={{ scale: 0.92 }}
              onClick={() => setShowSaved(true)}
              className="relative w-9 h-9 rounded-xl bg-white border border-slate-200
                flex items-center justify-center shadow-sm"
            >
              <Bookmark className="w-4 h-4 text-slate-600" />
              <AnimatePresence>
                {savedIds.length > 0 && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] bg-red-500
                      rounded-full text-[9px] font-black text-white flex items-center justify-center px-1"
                  >
                    {savedIds.length}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
            </div>
          </div>
        </div>

        {/* ── TABS ── */}
        <div className="flex items-center gap-2 px-4 pb-2.5 pt-1">
          {(["fresh", "upcoming"] as TabMode[]).map((tab) => {
            const count = tab === "fresh" ? freshProducts.length : upcomingProducts.length;
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => { setActiveTab(tab); setActiveFilter("all"); }}
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-black
                  transition-all duration-200 ${active
                    ? "bg-[#051F0A] text-[#B5E935] shadow-lg"
                    : "bg-white text-slate-500 border border-slate-200"
                  }`}
              >
                {tab === "fresh" ? (
                  <><Leaf className="w-3 h-3" /> Bu Gün</>
                ) : (
                  <><Clock className="w-3 h-3" /> Gələcək · İstək siyahım</>
                )}
                <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full ${
                  active ? "bg-[#B5E935]/20 text-[#B5E935]" : "bg-slate-100 text-slate-500"
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* ── CATEGORY FILTERS ── */}
        {activeTab === "fresh" && freshCategories.length > 0 && (
          <div className="flex items-center gap-1.5 px-4 pb-3 overflow-x-auto scrollbar-hide">
            <button
              onClick={() => setActiveFilter("all")}
              className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-bold transition-all ${
                activeFilter === "all"
                  ? "bg-[#B5E935] text-[#051F0A]"
                  : "bg-white text-slate-500 border border-slate-200"
              }`}
            >
              Hamısı
            </button>
            {freshCategories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveFilter(cat.id)}
                className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-bold transition-all ${
                  activeFilter === cat.id
                    ? "bg-[#B5E935] text-[#051F0A]"
                    : "bg-white text-slate-500 border border-slate-200"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── MAIN CONTENT ── */}
      <div className="mx-auto w-full max-w-[var(--sf-content-width)] space-y-4 px-3 py-4 pb-24">
        {activeTab === 'fresh' && <FreshTodayStoryBar title="Yeni məhsullara yaxından bax" stories={arrivalsPreview} showCatalogLink={false} onOpenStory={openStory} />}
        {catalogFailed && (
          <div role="status" className="mb-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            Məhsulların hamısı yüklənmədi. <button type="button" onClick={() => void refetchCatalog()} className="min-h-11 font-bold underline">Yenidən yoxla</button>
          </div>
        )}
        {catalogFetching && (!products.length || catalog?.pagination?.hasMore) && (
          <p role="status" className="mb-3 p-2 text-sm text-emerald-900">Məhsullar yüklənir…</p>
        )}
        {activeTab === "fresh" && <Link href="/fresh-today/wishlist" className="mb-4 flex min-h-11 items-center justify-end text-xs font-bold text-[#133c2c]">Gələcək məhsullar · İstək siyahım və ayırmalarım →</Link>}
        {activeTab === "upcoming" ? <FreshReservations /> : catalogFetching && !displayProducts.length ? null : displayProducts.length > 0 ? (
          activeTab === "fresh" ? (
            viewMode === "grid" ? (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                {displayProducts.slice(0, visibleCount).map((p, i) => (
                  <GridCard
                    key={p.id}
                    product={p}
                    index={i}
                    saved={savedIds.includes(p.id)}
                    onSave={() => handleSave(p.id)}
                    onQuickView={() => setQuickViewProduct(p)}
                    onStory={() => openStory(freshProducts.findIndex(product => product.id === p.id))}
                    onShare={() => handleShare(p)}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                {displayProducts.slice(0, visibleCount).map((p, i) => (
                  <FeedCard
                    key={p.id}
                    product={p}
                    index={i}
                    saved={savedIds.includes(p.id)}
                    onSave={() => handleSave(p.id)}
                    onShare={() => handleShare(p)}
                  />
                ))}
              </div>
            )
          ) : null
        ) : (
          /* Empty state */
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center py-20 text-center"
          >
            <motion.div
              animate={{ y: [0, -8, 0] }}
              transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut" }}
            >
              {activeTab === "fresh" ? (
                <Leaf className="w-16 h-16 text-slate-200" />
              ) : (
                <Calendar className="w-16 h-16 text-slate-200" />
              )}
            </motion.div>
            <h3 className="mt-5 text-lg font-black text-slate-700">
              {activeTab === "fresh" ? "Bu gün yeni məhsul yoxdur" : "Gözlənilən məhsul yoxdur"}
            </h3>
            <p className="text-sm text-slate-400 mt-1.5">
              {activeTab === "fresh"
                ? "Sabah daha çox olacaq 🌱"
                : "Tezliklə yeni məhsullar gəlir!"
              }
            </p>
            <Link
              href="/products"
              className="mt-6 inline-flex items-center gap-2 rounded-full
                bg-[#051F0A] px-6 py-3 text-sm font-bold text-[#B5E935]
                shadow-xl active:scale-95 transition-all"
            >
              <ShoppingBag className="w-4 h-4" />
              Bütün məhsullar
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>
        )}

        {/* ── HAZIR SƏBƏT İDEYALARI — yalnız "fresh" tab-da ── */}
        {activeTab === 'fresh' && <BasketIdeasCatalog variant="catalog" />}

        {/* ── BOTTOM CTA ── */}
        {activeTab === 'fresh' && visibleCount < displayProducts.length && (
          <button type="button" onClick={() => setVisibleWindow({ category: activeFilter, count: visibleCount + 16 })}
            className="mt-4 min-h-11 w-full rounded-full border border-[#b8c7ac] bg-ui-surface px-4 text-sm font-bold text-[#20392c] motion-safe:transition-transform motion-safe:active:scale-[.98]">
            Daha çox məhsul göstər ({visibleCount} / {displayProducts.length})
          </button>
        )}

        {displayProducts.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mt-6 relative overflow-hidden rounded-3xl
              bg-[#051F0A] p-6 text-center"
          >
            {/* Decorative blobs */}
            <div className="absolute -top-8 -right-8 w-32 h-32 bg-[#B5E935]/20
              rounded-full blur-2xl" />
            <div className="absolute -bottom-8 -left-8 w-32 h-32 bg-emerald-500/20
              rounded-full blur-2xl" />

            <div className="relative z-10">
              <motion.div
                animate={{ rotate: [0, 5, -5, 0], scale: [1, 1.05, 1] }}
                transition={{ repeat: Infinity, duration: 4 }}
              >
                <Crown className="w-10 h-10 text-[#B5E935] mx-auto" />
              </motion.div>
              <h2 className="mt-3 text-lg font-black text-white">
                Gələcək məhsullardan<br />ilk siz xəbərdar olun!
              </h2>
              <p className="mt-2 text-xs text-white/50 max-w-xs mx-auto">
                Bəyəndiyiniz məhsulları saxlayın, gələn kimi bildiriş alın
              </p>
              <div className="mt-4 flex flex-col gap-2.5">
                <button
                  onClick={() => setActiveTab("upcoming")}
                  className="flex items-center justify-center gap-2 bg-[#B5E935]
                    text-[#051F0A] font-black text-sm rounded-2xl py-3
                    active:scale-95 transition-all"
                >
                  <Bell className="w-4 h-4" />
                  Gələcək məhsulları gör ({upcomingProducts.length})
                </button>
                <Link
                  href="/products"
                  className="flex items-center justify-center gap-2 border border-white/20
                    text-white/70 font-bold text-sm rounded-2xl py-3
                    active:bg-white/10 transition-all"
                >
                  Bütün məhsullar <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </div>

      {/* ── STORY VIEWER ── */}
      {storySession && <StoryViewer
        products={storySession.products}
        startIndex={storySession.index}
        onClose={() => setStorySession(null)}
        onView={markStorySeen}
      />}

      {/* ── QUICK VIEW ── */}
      <QuickViewSheet
        product={quickViewProduct}
        open={!!quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />

      {/* ── SAVED DRAWER ── */}
      <SavedDrawer
        open={showSaved}
        onClose={() => setShowSaved(false)}
        savedIds={savedIds}
        products={products ?? []}
        onRemove={handleSave}
      />

      {/* ── TOAST — əvvəl state set olunur, amma heç vaxt render olunmurdu ── */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.msg}
            initial={{ opacity: 0, y: 24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 400, damping: 28 }}
            className="fixed bottom-24 left-1/2 z-[90] flex -translate-x-1/2 items-center gap-2
              rounded-full bg-[#051F0A]/95 px-4 py-2.5 text-xs font-bold text-white
              shadow-2xl shadow-black/30 backdrop-blur-md"
            role="status"
          >
            <span className="grid h-5 w-5 place-items-center rounded-full bg-[#B5E935]/20 text-[#B5E935]">
              {toast.icon ?? <Leaf className="h-3 w-3" />}
            </span>
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
