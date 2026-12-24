// src/app/(storefront)/products/ProductsPageClient.tsx
"use client";

import { CatalogQuickChoices } from '@/components/ui/molecules/CatalogQuickChoices';
import { BasketCampaign } from '@/components/ui/organisms/BasketCampaign';
import { useHydrated } from '@/hooks/useHydrated';
import { useBasketStore } from '@/stores/basketStore';
import { FREE_DELIVERY_THRESHOLD } from '@/lib/commerce/rules';
import { RegionCollection } from '@/components/ui/organisms/RegionCollection';
import { FreshTodayStoryBar, type FreshStoryItem } from '@/components/ui/molecules/FreshTodayStoryBar';
import { selectFreshArrivals } from '@/lib/commerce/fresh-arrivals';
import { getFirstImageUrl } from '@/utils/product';
import { productDisplayPrice } from '@/lib/calc';
import dynamic from 'next/dynamic';
import { matchesRegion, productRegions, regionById, type ProductRegionSetting } from '@/lib/commerce/regions';
import { useSearchParams } from 'next/navigation';
import { applyCatalogFilters, filterCatalog, catalogFiltersFromUrl } from '@/lib/commerce/catalog-filters';
import { finalPrice, isDiscountActive as discountActive } from '@/lib/calc';
import { useCountdownTimer } from '@/hooks/useCountdownTimer';
import {
  useMemo,
  useState,
  useCallback,
  useTransition,
  useDeferredValue,
  useRef,
  memo,
} from "react";
import { motion } from "@/lib/motion";
import {
  Search,
  BadgePercent,
  X,
  Leaf,
  Filter,
  Sparkles,
  Mountain,
  Package,
  AlertTriangle,
  TrendingUp,
  Truck,
  Flame,
  ShieldCheck,
  Clock,
  LayoutGrid,
  Rows3,
  ArrowUpDown,
} from "lucide-react";
import { useProgressiveStorefrontCatalog } from '@/hooks/useStorefrontCatalog';
import { useApp, type Category } from "@/lib/store";
import { useCatalogStoreSync } from "@/hooks/useCatalogStoreSync";
import { ProductFilter } from "@/components/admin/products/ProductFilter";
import { ProductGrid } from "@/components/ui/organisms/ProductGrid";
import { Button } from "@/components/atoms/button";
import { Input } from "@/components/atoms/input";
import { Select } from "@/components/atoms/select";
import { FilterState } from "@/utils/useProductFilter";
import type { Product } from "@/types/products";
import Link from "next/link";

const FreshTodayStoryModal = dynamic(() => import('@/components/ui/molecules/FreshTodayStoryModal').then(m => m.FreshTodayStoryModal), { ssr: false });

// ─── Tiplər ────────────────────────────────────────────────────────
export interface FormattedProduct {
  id: string;
  name: string;
  slug: string;
  price: number;
  basePrice: number;
  stock: number;
  totalStock: number;
  quantityStep: number;
  isSeasonal: boolean;
  soldCount: number;
  variants: Array<{
    id: string;
    name: string;
    price: number;
    stock: number;
    isDefault: boolean;
    unit?: string;
    costPrice?: number;
    arrivalCost?: number;
    minStock?: number;
    grade?: string;
    batchDate?: string;
  }>;
  tags: string[];
  categoryId?: string | null;
  isOrganic: boolean;
  archived: boolean;
  discountType?: string | null;
  discountValue?: number | null;
  discountStart?: string | null;
  discountEnd?: string | null;
  minStock: number;
  images: Array<{ id?: string; url: string; alt: string; displayOrder?: number }>;
  reviews?: Array<{ rating: number; id?: string }>;
  createdAt: string;
  updatedAt?: string;
  description: string;
  shortDescription?: string;
  originRegion?: string;
  isFeatured?: boolean;
  isNewArrival?: boolean;
  statusTags?: string[];
  benefits?: string[];
  unit?: string;
}

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  archived: boolean;
}

interface InitialData {
  products: FormattedProduct[];
  categories: CategoryItem[];
  pagination?: { page: number; hasMore: boolean };
}

const emptyCatalog: InitialData = { products: [], categories: [] };

// ─── Marketinq & Sosial Təsir Komponentləri ─────────────────────────

// Pulsuz Çatdırılma Məqsəd Barı
const FreeDeliveryGoal = memo(function FreeDeliveryGoal({
  currentSubtotal,
  threshold = FREE_DELIVERY_THRESHOLD,
}: {
  currentSubtotal: number;
  threshold?: number;
}) {
  const qualificationCents = Math.round(threshold * 100) + 1;
  const subtotalCents = Number.isFinite(currentSubtotal) ? Math.max(0, Math.round(currentSubtotal * 100)) : 0;
  const diff = Math.max(0, qualificationCents - subtotalCents) / 100;
  const progress = Math.min(100, Math.floor(subtotalCents / qualificationCents * 100));

  return (
    <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 p-3 sm:p-4 shadow-xs">
      <div className="flex items-center justify-between text-xs font-bold text-emerald-950 mb-1.5">
        <span className="flex items-center gap-1.5">
          <Truck className="h-4 w-4 text-emerald-600" />
          {diff === 0 ? (
            <span className="text-emerald-700">Təbriklər! Sifarişinizə <strong>PULSUZ Çatdırılma</strong> tətbiq olunur! 🎉</span>
          ) : (
            <span>Pulsuz çatdırılma üçün daha <strong className="text-emerald-700">{diff.toFixed(2)} ₼</strong> məhsul əlavə edin</span>
          )}
        </span>
        <span className="font-extrabold text-emerald-700">{progress}%</span>
      </div>
      <div className="h-2 w-full rounded-full bg-emerald-200/50 overflow-hidden">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500"
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.8, ease: "easeOut" }}
        />
      </div>
    </div>
  );
});

// A countdown is meaningful only when an actual active promotion has an end date.
const FlashSaleCounter = memo(function FlashSaleCounter({ products }: { products: FormattedProduct[] }) {
  const endsAt = products.filter(p => discountActive(p) && p.discountEnd)
    .reduce<number | undefined>((nearest, p) => {
      const value = new Date(p.discountEnd!).getTime();
      return nearest === undefined || value < nearest ? value : nearest;
    }, undefined);
  const [left, format] = useCountdownTimer(endsAt);
  if (endsAt === undefined || left === null || left <= 0) return null;
  return <div className="flex items-center gap-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 text-[11px] font-black text-amber-900">
    <Clock className="h-3.5 w-3.5" /><span>Ən yaxın təklifin bitməsi:</span><span className="font-mono">{format(left)}</span>
  </div>;
});

// ─── Stat Kartı ────────────────────────────────────────────────────
const StatBox = memo(function StatBox({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  color: "emerald" | "lime" | "rose" | "amber" | "blue" | "slate";
}) {
  const colorMap: Record<typeof color, string> = {
    emerald: "bg-emerald-50/90 text-emerald-900 border-emerald-200/80 shadow-emerald-500/5",
    lime: "bg-lime-50/90 text-lime-900 border-lime-200/80 shadow-lime-500/5",
    rose: "bg-rose-50/90 text-rose-900 border-rose-200/80 shadow-rose-500/5",
    amber: "bg-amber-50/90 text-amber-900 border-amber-200/80 shadow-amber-500/5",
    blue: "bg-blue-50/90 text-blue-900 border-blue-200/80 shadow-blue-500/5",
    slate: "bg-slate-50/90 text-slate-900 border-slate-200/80 shadow-slate-500/5",
  };
  return (
    <div
      className={`rounded-2xl p-2.5 sm:p-3 text-center backdrop-blur-md border shadow-sm transition-all duration-300 hover:scale-[1.02] ${colorMap[color]}`}
    >
      <div className="flex items-center justify-center gap-1 text-xl sm:text-2xl font-black tracking-tight">
        {icon}
        {value}
      </div>
      <p className="text-[10px] font-bold uppercase tracking-wider opacity-80 mt-0.5">{label}</p>
    </div>
  );
});

// ─── Kateqoriya Chip-ləri (Mobil Üfüqi Swipe) ────────────────────────
const CategorySwipeBar = memo(function CategorySwipeBar({
  categories,
  selectedId,
  onSelect,
}: {
  categories: CategoryItem[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="no-scrollbar flex items-center gap-2 overflow-x-auto py-2 px-1 -mx-1">
      <button
        onClick={() => onSelect("")}
        className={`shrink-0 rounded-2xl px-4 py-2 text-xs font-bold transition-all shadow-xs ${
          selectedId === ""
            ? "bg-store-brand text-store-on-brand shadow-store scale-[1.02]"
            : "border border-slate-200/80 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/30"
        }`}
      >
        🌿 Bütün Məhsullar
      </button>
      {categories.map((c) => {
        const isSelected = selectedId === c.id;
        return (
          <button
            key={c.id}
            onClick={() => onSelect(c.id)}
            className={`shrink-0 rounded-2xl px-4 py-2 text-xs font-bold transition-all shadow-xs ${
              isSelected
                ? "bg-store-brand text-store-on-brand shadow-store scale-[1.02]"
                : "border border-slate-200/80 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/30"
            }`}
          >
            {c.name}
          </button>
        );
      })}
    </div>
  );
});

// ─── FilterChip ───────────────────────────────────────────────────
const FilterChip = memo(function FilterChip({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ElementType;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-all active:scale-95 ${
        active
          ? "bg-store-brand text-store-on-brand shadow-store ring-2 ring-store-line"
          : "border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-slate-50"
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </button>
  );
});

// ─── Dəqiq Hesablama Köməkçiləri ──────────────────────────────────
function getTotalStock(product: FormattedProduct): number {
  if (typeof product.totalStock === "number" && product.totalStock >= 0) {
    return product.totalStock;
  }
  if (typeof product.stock === "number" && product.stock >= 0) {
    return product.stock;
  }
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    return product.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0);
  }
  return 0;
}

function getProductBasePrice(product: FormattedProduct): number {
  if (product.variants && product.variants.length > 0) {
    const def = product.variants.find((v) => v.isDefault) || product.variants[0];
    const p = Number(def?.price);
    if (!isNaN(p) && p > 0) return p;
  }
  const base = Number(product.price || product.basePrice || 0);
  return isNaN(base) ? 0 : base;
}

function normalizeStock(product: FormattedProduct): FormattedProduct {
  const stock = getTotalStock(product);
  const resolvedPrice = getProductBasePrice(product);
  return {
    ...product,
    stock,
    totalStock: stock,
    price: resolvedPrice,
    basePrice: resolvedPrice,
  };
}

const DEFAULT_FILTERS: FilterState = {
  searchTerm: "",
  categoryId: "",
  showArchived: false,
  stockFilter: "all",
  discountOnly: false,
  minPrice: "",
  maxPrice: "",
  minRating: "",
  sortKey: "newest",
};

// ─── Əsas Komponent ───────────────────────────────────────────────
export function ProductsPageClient({
  initialData: serverData,
  regionSettings,
  referenceTime,
}: {
  initialData?: InitialData;
  regionSettings?: ProductRegionSetting[];
  referenceTime: number;
}) {
  const { data: initialData, isError: catalogError, isFetching: catalogFetching, refetch: refetchCatalog } = useProgressiveStorefrontCatalog<InitialData>(serverData ?? emptyCatalog);
  const catalogIncomplete = !initialData || Boolean(initialData.pagination?.hasMore) || (!serverData && !initialData.products.length && (catalogFetching || catalogError));
  const catalogLoading = catalogIncomplete && !catalogError;
  const addToCart = useApp(state => state.addToCart);
  const cartSubtotal = useApp(state => state.cartTotal());
  const basketSubtotal = useBasketStore(state => state.items.reduce((sum, item) => sum + item.price * item.quantity, 0));
  const hydrated = useHydrated();
  const currentCartTotal = hydrated ? cartSubtotal + basketSubtotal : 0;
  const storefrontConfig = useApp(state => state.storefrontConfig);

  const currency = storefrontConfig?.currency || "AZN";
  const [isPending, startTransition] = useTransition();

  const searchParams = useSearchParams();
  const regionRegistry = useMemo(() => productRegions(regionSettings), [regionSettings]);
  const region = regionById(searchParams.get('region'), regionRegistry);
  const regionId = region?.id ?? '';
  const filters = useMemo<FilterState>(() => {
    const fromUrl = catalogFiltersFromUrl(searchParams);
    // URL-də sort yoxdursa adminin defolt sıralamasını tətbiq et
    if (fromUrl.sortKey === "newest" && !searchParams.get("sort")) {
      const mapped: Record<string, FilterState["sortKey"]> = {
        "price-asc": "price_asc",
        "price-desc": "price_desc",
        popular: "popular",
        "name-asc": "newest",
        newest: "newest",
      };
      const key = mapped[storefrontConfig?.defaultSort ?? ""];
      if (key) return { ...fromUrl, sortKey: key };
    }
    return fromUrl;
  }, [searchParams, storefrontConfig?.defaultSort]);
  const [viewOverride, setViewMode] = useState<"grid" | "list">();
  const defaultLayout = storefrontConfig?.productViewMode ?? storefrontConfig?.productCardConfig?.layout;
  const viewMode = viewOverride ?? (defaultLayout === "list" ? "list" : "grid");
  const filterDrawer = useRef<HTMLDialogElement>(null);

  const deferredSearch = useDeferredValue(filters.searchTerm);
  const deferredFilters = useDeferredValue(filters);

  const sourceProducts = initialData?.products ?? emptyCatalog.products;
  const normalizedProducts = useMemo<FormattedProduct[]>(
    () => sourceProducts.map(normalizeStock),
    [sourceProducts],
  );

  const categoriesList = initialData?.categories ?? emptyCatalog.categories;

  // Store hydration — imza dedupe ilə (useCatalogStoreSync)
  useCatalogStoreSync('products', normalizedProducts as unknown as Product[], { categories: categoriesList as unknown as Category[], mode: 'upsert' });

  // "Kənddən yeni gələnlər" — Instagram story zolağı
  const [storySession, setStorySession] = useState<{ items: Product[]; index: number } | null>(null);
  const arrivals = useMemo(
    () => selectFreshArrivals(normalizedProducts, referenceTime).slice(0, 10),
    [normalizedProducts, referenceTime],
  );
  const freshStories = useMemo<FreshStoryItem[]>(() => arrivals.map(p => ({
      id: p.id,
      productName: p.name,
      farmName: p.originRegion || 'Yaylaq',
      region: p.originRegion || 'Azərbaycan',
      imageSrc: getFirstImageUrl({ images: p.images } as unknown as Product),
      pricePerUnit: `${productDisplayPrice(p as unknown as Product).toFixed(2)} ₼`,
      isNew: p.isNewArrival,
      isBestSeller: p.isFeatured,
      description: p.shortDescription || p.description,
    })), [arrivals]);
  const freshStoryProducts = arrivals as unknown as Product[];

  // Dəqiq Filtrasiya və Sıralama
  const filteredProducts = useMemo<FormattedProduct[]>(() => {
    return filterCatalog(normalizedProducts.filter(product => matchesRegion(product.originRegion, regionId, regionRegistry)), { ...deferredFilters, searchTerm: deferredSearch });
  }, [normalizedProducts, deferredSearch, deferredFilters, regionId, regionRegistry]);

  // Marketinq Statistikası
  const stats = useMemo(() => {
    const total = filteredProducts.length;
    const organicCount = filteredProducts.filter((p) => p.isOrganic).length;
    const at = new Date(referenceTime);
    const discountedCount = filteredProducts.filter(product => discountActive(product, at)).length;

    let avgSaving = 0;
    let savingItems = 0;

    for (const p of filteredProducts) {
      const base = getProductBasePrice(p);
      if (base > 0 && discountActive(p, at)) {
        const now = finalPrice(base, p.discountType, p.discountValue);
        if (now < base) {
          avgSaving += base - now;
          savingItems++;
        }
      }
    }

    return {
      total,
      organicCount,
      discountedCount,
      avgSaving: savingItems > 0 ? avgSaving / savingItems : 0,
    };
  }, [filteredProducts, referenceTime]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.searchTerm) count++;
    if (filters.categoryId) count++;
    if (filters.stockFilter !== "all") count++;
    if (filters.discountOnly) count++;
    if (filters.minPrice) count++;
    if (filters.maxPrice) count++;
    if (filters.minRating) count++;
    if (filters.sortKey !== "newest") count++;
    return count;
  }, [filters]);

  const itemsPerPage = useMemo(() => {
    const n = parseInt(storefrontConfig?.productsPerPage ?? "", 10);
    return Number.isFinite(n) && n > 0 ? Math.min(n, 48) : 12;
  }, [storefrontConfig?.productsPerPage]);

  const gridColumns = useMemo(() => {
    const n = parseInt(storefrontConfig?.gridColumns ?? "", 10);
    return n === 2 || n === 3 || n === 4 ? (n as 2 | 3 | 4) : undefined;
  }, [storefrontConfig?.gridColumns]);

  // Handlers
  const handleFilterChange = useCallback((newFilters: FilterState) => {
    const url = new URL(window.location.href);
    applyCatalogFilters(url.searchParams, newFilters);
    if (url.href !== window.location.href) window.history.replaceState(null, '', url);
  }, []);

  const handleCategorySelect = useCallback((categoryId: string) => {
    handleFilterChange({ ...filters, categoryId });
  }, [filters, handleFilterChange]);

  const clearAllFilters = useCallback(() => handleFilterChange(DEFAULT_FILTERS), [handleFilterChange]);

  const handleViewModeChange = useCallback((mode: "grid" | "list") => {
    startTransition(() => {
      setViewMode(mode);
    });
  }, []);

  const handleOpenDrawer = useCallback(() => {
    if (filterDrawer.current && !filterDrawer.current.open) filterDrawer.current.showModal();
  }, []);
  const handleCloseDrawer = useCallback(() => filterDrawer.current?.close(), []);

  const handleClearAndClose = useCallback(() => {
    clearAllFilters();
    handleCloseDrawer();
  }, [clearAllFilters, handleCloseDrawer]);


  return (
    <div className="relative min-h-screen overflow-x-hidden bg-store-canvas pb-24 text-store-ink">
      {/* FOMO Live Purchase Popup */}


      {/* Arxa Fon Qatları */}
      <div className="pointer-events-none fixed inset-0 hidden overflow-hidden md:block" aria-hidden>
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="absolute top-1/2 -right-32 h-96 w-96 rounded-full bg-amber-300/10 blur-3xl" />
        <div className="absolute -bottom-32 left-1/3 h-96 w-96 rounded-full bg-teal-400/10 blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8 py-4 sm:py-8 space-y-6">

        {/* ─── Marketinq Qatı: Çatdırılma Məqsədi və Təcili Endirim Sayğacı ─── */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex-1">
            <FreeDeliveryGoal currentSubtotal={currentCartTotal} />
          </div>
          <div className="shrink-0 flex items-center justify-between sm:justify-end gap-2">
            <FlashSaleCounter products={normalizedProducts} />
          </div>
        </div>

        {/* ─── Premium Hero Banner ─── */}
        <motion.div
          initial={{ opacity: 0, y: -15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-950 p-6 sm:p-8 text-white shadow-xl shadow-emerald-900/15"
        >
          <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl" />
          <div className="absolute -bottom-20 -left-20 h-56 w-56 rounded-full bg-amber-400/15 blur-3xl" />

          <div className="absolute bottom-3 right-6 text-white/5 pointer-events-none" aria-hidden>
            <Mountain className="h-40 w-40" strokeWidth={0.6} />
          </div>

          <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/30 px-3.5 py-1 text-xs font-bold text-emerald-300 backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                Gədəbəy Dağlarının 100% Təbii Bərəkəti
              </div>
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight">
                Təbii Kənd Məhsulları Kataloqu
              </h1>
              <p className="text-emerald-100/90 text-xs sm:text-sm leading-relaxed max-w-xl">
                Qatqısız dağ balı, kərə yağı, motal pendirləri və təmiz nemətlər. Məhsulları bölgəyə, qiymətə və stok vəziyyətinə görə seçin.
              </p>

              {/* USP Tezlik Zolağı */}
              <div className="flex flex-wrap items-center gap-3 pt-2 text-xs font-semibold text-emerald-200">
                <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-400" /> Keyfiyyət Zəmanəti</span>
                <span className="flex items-center gap-1.5"><Truck className="h-4 w-4 text-teal-400" /> 24-48 Saat Çatdırılma</span>
                <span className="flex items-center gap-1.5"><Leaf className="h-4 w-4 text-lime-400" /> Ekoloji Təmiz</span>
              </div>
            </div>

            {/* Stat Qutuları */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 shrink-0 text-slate-900">
              <StatBox label="Məhsul" value={stats.total} icon={<Package className="h-4 w-4 text-emerald-700" />} color="emerald" />
              <StatBox label="Organik" value={stats.organicCount} icon={<Leaf className="h-4 w-4 text-lime-700" />} color="lime" />
              <StatBox label="Endirim" value={stats.discountedCount} icon={<BadgePercent className="h-4 w-4 text-rose-700" />} color="rose" />
              <StatBox label="Qənaət" value={`${stats.avgSaving.toFixed(1)} ₼`} icon={<TrendingUp className="h-4 w-4 text-amber-700" />} color="amber" />
            </div>
          </div>
        </motion.div>

        {region && <div className="flex justify-between rounded-xl bg-[#eee8d9] p-4 text-[#263d2b]"><strong>{region.name} məhsulları</strong><Link href="/products" className="underline">Bütün bölgələr</Link></div>}
        {freshStories.length > 0 && (
          <FreshTodayStoryBar
            title="Kənddən yeni gələnlər"
            stories={freshStories}
            onOpenStory={index => setStorySession({ items: freshStoryProducts, index })}
          />
        )}
        <CatalogQuickChoices filters={filters} onChange={handleFilterChange} />
        <a href="#catalog-region-guide" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ui-ink underline underline-offset-4">
          Bölgələr üzrə kəşf et <Mountain size={17} aria-hidden="true" />
        </a>
        {/* ─── Kateqoriyalar üzrə Swipe Zolağı (Mobil & Desktop) ─── */}
        <div className="bg-white/80 backdrop-blur-md rounded-2xl border border-slate-200/70 p-2 shadow-xs">
          <CategorySwipeBar
            categories={categoriesList}
            selectedId={filters.categoryId}
            onSelect={handleCategorySelect}
          />
        </div>

        {/* ─── Əsas Filter Nəzarət Paneli (Desktop & Tablet) ─── */}
        <div className="hidden lg:block">
          <ProductFilter
            filters={filters}
            onFilterChange={handleFilterChange}
            onViewModeChange={handleViewModeChange}
            defaultViewMode={viewMode}
          />
        </div>

        {/* ─── Mobil Hərəkətli Axtarış & Filter Düymələri ─── */}
        <div className="lg:hidden flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filters.searchTerm}
              onChange={(e) => handleFilterChange({ ...filters, searchTerm: e.target.value })}
              placeholder="Məhsul adı, kateqoriya axtar..."
              className="w-full rounded-ui border border-ui-line bg-ui-surface py-2.5 pl-10 pr-4 text-xs font-semibold focus:border-emerald-600 focus:outline-none shadow-xs"
            />
            {filters.searchTerm && (
              <button
                onClick={() => handleFilterChange({ ...filters, searchTerm: "" })}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Mobil Görünüş Rejimi Dəyişdirici */}
          <div className="flex items-center rounded-ui border border-ui-line bg-ui-surface p-1 shadow-xs shrink-0">
            <button
              onClick={() => handleViewModeChange("grid")}
              className={`p-1.5 rounded-xl transition ${viewMode === "grid" ? "bg-store-brand text-store-on-brand" : "text-store-muted"}`}
              aria-label="Grid görünüşü"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              onClick={() => handleViewModeChange("list")}
              className={`p-1.5 rounded-xl transition ${viewMode === "list" ? "bg-store-brand text-store-on-brand" : "text-store-muted"}`}
              aria-label="List görünüşü"
            >
              <Rows3 className="h-4 w-4" />
            </button>
          </div>

          {/* Mobil Filter Trigger */}
          <Button
            variant="primary"
            aria-label="Filtrləri aç"
            aria-haspopup="dialog"
            aria-controls="catalog-mobile-filters"
            onClick={handleOpenDrawer}
            className="inline-flex items-center gap-1.5 rounded-2xl py-2.5 px-3.5 text-xs font-bold shrink-0 shadow-md shadow-emerald-700/20 active:scale-95"
          >
            <Filter className="h-4 w-4" />
            Filtr
            {activeFilterCount > 0 && (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[10px] font-black text-emerald-800">
                {activeFilterCount}
              </span>
            )}
          </Button>
        </div>

        {/* Tez Seçim Çipləri (Quick Filters) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
          <FilterChip
            active={filters.discountOnly}
            onClick={() => handleFilterChange({ ...filters, discountOnly: !filters.discountOnly })}
            icon={Flame}
            label="Yalnız Endirimdə Olanlar"
          />
          <FilterChip
            active={filters.stockFilter === "in_stock"}
            onClick={() =>
              handleFilterChange({
                ...filters,
                stockFilter: filters.stockFilter === "in_stock" ? "all" : "in_stock",
              })
            }
            icon={Package}
            label="Anbarda Var"
          />
          <FilterChip
            active={filters.sortKey === "price_asc"}
            onClick={() =>
              handleFilterChange({
                ...filters,
                sortKey: filters.sortKey === "price_asc" ? "newest" : "price_asc",
              })
            }
            icon={ArrowUpDown}
            label="Əvvəlcə Ucuz"
          />
          <FilterChip
            active={filters.sortKey === "popular"}
            onClick={() =>
              handleFilterChange({
                ...filters,
                sortKey: filters.sortKey === "popular" ? "newest" : "popular",
              })
            }
            icon={TrendingUp}
            label="Ən Çox Satılan"
          />
        </div>

        {/* Pending & Filter Nəticə Barı */}
        <div className="flex items-center justify-between text-xs text-slate-500 font-semibold px-1">
          <div className="flex items-center gap-2">
            {isPending || catalogLoading ? (
              <span className="flex items-center gap-1.5 text-emerald-700 font-bold">
                <span className="h-3 w-3 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
                {catalogLoading ? 'Kataloq yüklənir…' : 'Filtrlənir…'}
              </span>
            ) : !catalogIncomplete && (
              <span>Cəmi <strong>{filteredProducts.length}</strong> təbii məhsul tapıldı</span>
            )}
          </div>

          {activeFilterCount > 0 && (
            <button
              onClick={clearAllFilters}
              className="text-rose-600 hover:text-rose-700 hover:underline flex items-center gap-1 font-bold"
            >
              <X className="h-3 w-3" /> Filtrləri sıfırla ({activeFilterCount})
            </button>
          )}
        </div>

        {/* ─── Əsas Məhsul Qridi ─── */}
        {catalogIncomplete && catalogError && (
          <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Kataloqun bütün səhifələri yüklənmədi.{' '}
            <button type="button" className="font-semibold underline" disabled={catalogFetching} onClick={() => void refetchCatalog()}>
              Yenidən yoxla
            </button>
          </div>
        )}
        {filteredProducts.length > 0 ? (
          <ProductGrid
            // Runtime-da formatPublicProducts tam Product qaytarır; FormattedProduct yalnız dar görünüşdür
            products={filteredProducts as unknown as Product[]}
            currency={currency}
            addToCart={addToCart}
            variant="default"
            showControls={false}
            viewMode={viewMode}
            itemsPerPage={itemsPerPage}
            gridColumns={gridColumns}
          />
        ) : !catalogIncomplete && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="my-12 rounded-ui-lg border-2 border-dashed border-emerald-200 bg-ui-surface p-10 text-center shadow-xs"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 text-amber-500 mb-3">
              <AlertTriangle className="h-8 w-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">Axtarışınıza uyğun məhsul tapılmadı</h3>
            <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
              Zəhmət olmasa filtrləri dəyişdirin və ya fərqli axtarış sözü daxil edin.
            </p>
            <Button variant="primary" onClick={clearAllFilters} className="mt-5 rounded-2xl px-6">
              Bütün Filtrləri Sıfırla
            </Button>
          </motion.div>
        )}

        <div id="catalog-region-guide" className="scroll-mt-28">
          <RegionCollection active={regionId} regionSettings={regionSettings} />
        </div>
        <BasketCampaign image="ingredients" className="mt-12" />
      </div>

      {/* ─── Mobil Hərəkətli Bottom-Sheet Filter Qutusu (Native App Təcrübəsi) ─── */}
      <dialog id="catalog-mobile-filters" ref={filterDrawer} aria-labelledby="catalog-mobile-filters-heading"
        onClick={event => { if (event.target === event.currentTarget) handleCloseDrawer(); }}
        className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-ui-lg bg-ui-surface text-ui-ink shadow-ui-raised backdrop:bg-black/50">
        <div className="flex min-w-0 flex-col">
              {/* Tutacaq zolağı (Drag Pill) */}
              <div className="flex justify-center pt-3 pb-1">
                <div className="h-1.5 w-12 rounded-full bg-slate-300" />
              </div>

              {/* Drawer Header */}
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
                <div>
                  <h2 id="catalog-mobile-filters-heading" className="text-base font-bold text-ui-ink">Məhsul filtrləri</h2>
                  <p className="text-[11px] text-slate-500">{filteredProducts.length} məhsul uyğundur</p>
                </div>
                <button
                  onClick={handleCloseDrawer}
                  className="rounded-full bg-slate-100 p-2 text-slate-500 hover:bg-slate-200 transition"
                  aria-label="Bağla"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Drawer Body (Scrollable) */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
                {/* Kateqoriya Seçimi */}
                <div>
                  <label className="mb-1.5 block text-xs font-black uppercase text-slate-600">Kateqoriya</label>
                  <Select
                    name="mobileCategory"
                    value={filters.categoryId}
                    onChange={(value) => handleFilterChange({ ...filters, categoryId: value as string })}
                    options={[{ value: "", label: "Hamısı" }, ...categoriesList.map((c) => ({ value: c.id, label: c.name }))]}
                  />
                </div>

                {/* Qiymət Aralığı */}
                <div>
                  <label className="mb-1.5 block text-xs font-black uppercase text-slate-600">Qiymət Aralığı (₼)</label>
                  <div className="flex items-center gap-2">
                    <Input
                      name="mobileMinPrice"
                      type="number"
                      min={0}
                      placeholder="Min ₼"
                      value={filters.minPrice}
                      onChange={(value) => handleFilterChange({ ...filters, minPrice: value as string })}
                    />
                    <span className="font-bold text-slate-400">—</span>
                    <Input
                      name="mobileMaxPrice"
                      type="number"
                      min={0}
                      placeholder="Max ₼"
                      value={filters.maxPrice}
                      onChange={(value) => handleFilterChange({ ...filters, maxPrice: value as string })}
                    />
                  </div>
                </div>

                {/* Sıralama */}
                <div>
                  <label className="mb-1.5 block text-xs font-black uppercase text-slate-600">Sıralama Qaydası</label>
                  <select
                    value={filters.sortKey}
                    onChange={event => {
                      const sort = event.currentTarget.value;
                      const { sortKey } = catalogFiltersFromUrl(new URLSearchParams({ sort }));
                      handleFilterChange({ ...filters, sortKey });
                    }}
                    className="w-full rounded-ui border border-ui-line bg-ui-surface p-3 text-xs font-bold text-ui-ink focus:outline-none"
                  >
                    <option value="newest">Ən Yenilər</option>
                    <option value="popular">Ən Çox Satılan</option>
                    <option value="price_asc">Qiymət: Ucuzdan Bahaya</option>
                    <option value="price_desc">Qiymət: Bahadan Ucuza</option>
                    <option value="rating">Reytinqə Görə</option>
                  </select>
                </div>

                {/* Xüsusiyyət Çipləri */}
                <div>
                  <label className="mb-2 block text-xs font-black uppercase text-slate-600">Xüsusiyyətlər</label>
                  <div className="flex flex-wrap gap-2">
                    <FilterChip
                      active={filters.stockFilter === "in_stock"}
                      onClick={() =>
                        handleFilterChange({
                          ...filters,
                          stockFilter: filters.stockFilter === "in_stock" ? "all" : "in_stock",
                        })
                      }
                      icon={Package}
                      label="Anbarda Var"
                    />
                    <FilterChip
                      active={filters.discountOnly}
                      onClick={() => handleFilterChange({ ...filters, discountOnly: !filters.discountOnly })}
                      icon={Flame}
                      label="Endirimli Məhsullar"
                    />
                    <FilterChip
                      active={filters.stockFilter === "low_stock"}
                      onClick={() =>
                        handleFilterChange({
                          ...filters,
                          stockFilter: filters.stockFilter === "low_stock" ? "all" : "low_stock",
                        })
                      }
                      icon={AlertTriangle}
                      label="Tükənmək Üzrə"
                    />
                  </div>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="border-t border-slate-100 p-4 space-y-2 bg-slate-50/70">
                <Button variant="primary" className="w-full rounded-2xl py-3 text-xs font-black" onClick={handleCloseDrawer}>
                  Tətbiq Et ({filteredProducts.length} məhsul)
                </Button>
                <Button variant="ghost" className="w-full text-xs font-bold text-rose-600" onClick={handleClearAndClose}>
                  Bütün Filtrləri Sıfırla
                </Button>
              </div>
        </div>
      </dialog>

      {storySession && (
        <FreshTodayStoryModal
          open
          initialIndex={storySession.index}
          onClose={() => setStorySession(null)}
          items={storySession.items}
        />
      )}
    </div>
  );
}