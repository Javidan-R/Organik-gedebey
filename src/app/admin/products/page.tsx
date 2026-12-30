// src/app/admin/products/page.tsx
'use client';
import { Can } from '@/components/auth/Can';

import Link from 'next/link';
import { useMemo, useState, useCallback, useDeferredValue, useSyncExternalStore } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Search, AlertTriangle, Archive, PackageSearch,
  Filter, LayoutGrid, Rows3, SlidersHorizontal,
  X, Percent, Layers, Star, BadgeDollarSign, Download,
} from 'lucide-react';

import toast from 'react-hot-toast';
import {
  useProducts as useProductsAPI, useArchiveProduct, useUnarchiveProduct, useDeleteProduct, useBulkArchiveProducts,

} from '@/hooks/useProducts';
import { useAdminCategories as useCategoriesAPI } from '@/hooks/useCategories'; // və ya kateqoriya hook-unun olduğu yol
import { Input } from '@/components/atoms/input';
import { Select } from '@/components/atoms/select';
import { Button } from '@/components/atoms/button';
import { ProductCard } from '@/components/admin/products/ProductCard';
import dynamic from 'next/dynamic';
const ProductEditModal = dynamic(() => import('@/components/admin/products/ProductEditModal'), { loading: () => <p role="status" className="fixed bottom-4 left-4 rounded-ui-sm bg-ui-surface p-4 shadow-lg">Redaktor yüklənir…</p> });
import { SkeletonGrid } from '@/components/admin/molecules/SkeletonGrid';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { ProductStatistic } from '@/components/admin/products/ProductStatistic';
import { ID, Product, ProductCardViewMode } from '@/types/products';
import { FilterState, useProductFilters } from '@/utils/useProductFilter';
import { productTotalStock, productDisplayPrice } from '@/lib/calc';
import { adminFetch } from '@/lib/fetch-admin';
import { browserUuid } from '@/lib/browser-uuid';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { productDraftKey, readProductDraft } from '@/lib/commerce/product-editor-draft';

const subscribeDraft = () => () => {};

type ProductEditor =
  | { mode: 'create'; duplicateOf?: Product | null }
  | { mode: 'edit'; product: Product };

export default function AdminProducts() {
  const [viewMode, setViewMode]         = useState<ProductCardViewMode>('grid');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [editorChoice, setEditor] = useState<ProductEditor | null | undefined>(undefined);
  const { user } = useAdminAuth();
  const hasCreateDraft = useSyncExternalStore(subscribeDraft, () => Boolean(user && readProductDraft(productDraftKey(user.id, 'create'))), () => false);
  const editor = editorChoice === undefined ? (hasCreateDraft ? { mode: 'create' as const } : null) : editorChoice;
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const { mutateAsync: bulkChange, isPending: bulkBusy } = useBulkArchiveProducts();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);

  const [filters, setFilters] = useState<FilterState>({
    searchTerm: '', categoryId: '', showArchived: false,
    stockFilter: 'all', discountOnly: false,
    minPrice: '', maxPrice: '', minRating: '', sortKey: 'newest',
  });

  // ── Data ──────────────────────────────────────────────────────
  const productsQuery = useProductsAPI();
  const categoriesQuery = useCategoriesAPI();
  const { mutateAsync: archiveProduct } = useArchiveProduct();
  const { mutateAsync: unarchiveProduct } = useUnarchiveProduct();
  const { mutateAsync: deleteProduct } = useDeleteProduct();
  // Server data is authoritative; persisted browser data must not hide updates or deletions.
  const products = productsQuery.data ?? [];
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);

  const deferredSearch = useDeferredValue(filters.searchTerm);
  const deferredFilters = useMemo(() => ({ ...filters, searchTerm: deferredSearch }), [filters, deferredSearch]);
  const filteredProducts = useProductFilters(products, deferredFilters);
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageProducts = useMemo(() => filteredProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize), [filteredProducts, currentPage, pageSize]);

  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map(category => [category.id, category.name])) as Record<ID, string>,
    [categories],
  );

  const archivedProductCount = products.filter(product => product.archived).length;
  const activeProductCount = products.length - archivedProductCount;

  const handleFilterChange = useCallback(<K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setPage(1);
    setFilters(prev => ({ ...prev, [key]: value }));
  }, []);

  const handleResetAdvanced = useCallback(() => {
    setPage(1);
    setFilters(prev => ({
      ...prev,
      stockFilter: 'all', discountOnly: false,
      minPrice: '', maxPrice: '', minRating: '', sortKey: 'newest',
    }));
  }, []);

  // ── Toplu seçim ──────────────────────────────────────────────
  const toggleSelect = useCallback((p: Product) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(p.id)) next.delete(p.id); else next.add(p.id);
      return next;
    });
  }, []);

  const selectAllFiltered = useCallback(() => {
    setSelectedIds(new Set(filteredProducts.map(p => p.id)));
  }, [filteredProducts]);

  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);

  // Yalnız cari filtr nəticəsində görünən seçimlər sayılır/tətbiq olunur
  const visibleSelectedIds = useMemo(() => {
    const visible = new Set(filteredProducts.map(p => p.id));
    return new Set([...selectedIds].filter(id => visible.has(id)));
  }, [selectedIds, filteredProducts]);

  const bulkArchive = useCallback(async () => {
    const ids = [...visibleSelectedIds];
    if (ids.length === 0 || bulkBusy) return;
    if (!window.confirm(`${ids.length} məhsul ${filters.showArchived ? 'arxivdən çıxarılsın' : 'arxivləşdirilsin'}?`)) return;
    try {
      const result = await bulkChange({ ids, archived: filters.showArchived ? false : true });
      setSelectedIds(new Set(result.failed));
      if (result.changed.length) toast.success(`${result.changed.length} məhsul ${filters.showArchived ? 'bərpa edildi' : 'arxivləşdirildi'}`);
      if (result.failed.length) toast.error(`${result.failed.length} məhsul üzrə əməliyyat tamamlanmadı`);
    } catch { toast.error('Toplu əməliyyat alınmadı'); }
  }, [visibleSelectedIds, bulkBusy, bulkChange, filters.showArchived]);

  // ── Actions ───────────────────────────────────────────────────
  // NOTE: Delete confirmation is now handled INSIDE ProductCard.
  // The page just passes the raw deleteProduct function.
  const handleArchiveProduct = useCallback(async (id: ID) => {
    try { await archiveProduct(id); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Məhsul arxivləşdirilmədi'); }
  }, [archiveProduct]);
  const handleUnarchiveProduct = useCallback(async (id: ID) => {
    try { await unarchiveProduct(id); toast.success('Məhsul arxivdən çıxarıldı'); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Məhsul bərpa edilmədi'); }
  }, [unarchiveProduct]);
  const handleDeleteProduct = useCallback((id: ID) => deleteProduct(id), [deleteProduct]);

  const handleCreateNew = useCallback(() => setEditor({ mode: 'create' }), []);

  // ── Məhsul kopyalama — tam məlumatla yeni məhsul redaktoru açır ──
  const [duplicating, setDuplicating] = useState(false);
  const handleDuplicate = useCallback(async (p: Product) => {
    if (duplicating) return;
    setDuplicating(true);
    try {
      const data = await adminFetch<{ product: Product }>(`/api/admin/products/${p.id}`);
      const full = data.product;
      if (!full) throw new Error('Məhsul məlumatı alınmadı');
      const now = new Date().toISOString();
      const copy: Product = {
        ...full,
        id: browserUuid(),
        name: `${full.name} (kopya)`.slice(0, 200),
        slug: '',
        soldCount: 0,
        isFeatured: false,
        archived: false,
        createdAt: now,
        updatedAt: now,
        reviews: [],
        variants: (full.variants ?? []).map(v => ({ ...v, id: '', sku: undefined, stock: 0, updatedAt: undefined })),
        images: full.images ?? [],
      };
      setEditor({ mode: 'create', duplicateOf: copy });
      toast.success('Məhsul surəti redaktorda açıldı — stok sıfırlandı');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Məhsul kopyalanmadı');
    } finally {
      setDuplicating(false);
    }
  }, [duplicating]);

  // ── CSV Export — filtrlanmış məhsulları endir ─────────────────
  const handleExportCsv = useCallback(() => {
    const esc = (v: unknown) => {
      const raw = v == null ? '' : String(v);
      const s = typeof v === 'string' && /^[\s]*[=+@-]/.test(raw) ? `'${raw}` : raw;
      return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ['Ad', 'Slug', 'Kateqoriya', 'Qiymət (AZN)', 'Stok', 'Vəziyyət', 'Endirimli', 'Seçilmiş', 'Yaradılma'];
    const rows = filteredProducts.map(p => [
      p.name,
      p.slug ?? '',
      categoryMap[p.categoryId as ID] ?? '',
      productDisplayPrice(p).toFixed(2),
      productTotalStock(p),
      p.archived ? 'Arxiv' : 'Aktiv',
      p.discountType && p.discountValue ? 'Bəli' : 'Xeyr',
      p.isFeatured ? 'Bəli' : 'Xeyr',
      p.createdAt ? new Date(p.createdAt).toISOString().slice(0, 10) : '',
    ]);
    const csv = '﻿' + [header, ...rows].map(r => r.map(esc).join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mehsullar-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`${rows.length} məhsul CSV olaraq yükləndi`);
  }, [filteredProducts, categoryMap]);
  const handleEdit = useCallback((product: Product | null) => {
    setEditor(product ? { mode: 'edit', product } : null);
  }, []);

  const showSkeleton = productsQuery.isPending;

  const pullToRefresh = usePullToRefresh(async () => {
    await Promise.all([productsQuery.refetch(), categoriesQuery.refetch()]);
  }, !editor);

  return (
    <div className="admin-page-enter relative min-h-screen bg-slate-50">
      {pullToRefresh.element}

      {/* ── HEADER ─────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 border-b border-emerald-100 bg-white/80 px-4 py-3 shadow-sm backdrop-blur-md md:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="mt-1 flex items-center gap-2 text-xl font-extrabold text-slate-900 sm:text-2xl md:text-3xl">
              <PackageSearch className="h-6 w-6 shrink-0 text-emerald-600 sm:h-7 sm:w-7" />
              Məhsullar
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900 md:block">
              Aktiv:{' '}
              <span className="font-bold">{productsQuery.data ? activeProductCount : '—'}</span> · Arxiv:{' '}
              <span className="font-bold">{productsQuery.data ? archivedProductCount : '—'}</span>
            </div>
            <Can permission="reports:export"><Button type="button" variant="ghost" onClick={handleExportCsv}
              className="hidden sm:inline-flex items-center gap-1.5 px-3"
              title="Filtrlənmiş məhsulları CSV endir"
            >
              <Download className="h-4 w-4" /> <span className="hidden md:inline">CSV</span>
            </Button></Can>
            <Can permission="products:write"><Button type="button" variant="primary" onClick={handleCreateNew} className="px-3 sm:px-4">
              <Plus className="h-4 w-4" /> <span className="hidden sm:inline">Yeni məhsul</span><span className="sm:hidden">Yeni</span>
            </Button></Can>
          </div>
        </div>
      </header>

      {/* ── MAIN ───────────────────────────────────────────────── */}
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 pb-24 pt-4 md:px-6 md:pt-6">
        {(productsQuery.isError || categoriesQuery.isError) && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{productsQuery.error?.message ?? categoriesQuery.error?.message ?? 'Məlumat yüklənmədi.'} <button type="button" className="underline" onClick={() => { void productsQuery.refetch(); void categoriesQuery.refetch(); }}>Yenidən cəhd et</button></div>}
        <Link className="w-fit rounded-ui-sm border border-emerald-200 bg-ui-surface px-4 py-2 text-sm font-semibold text-emerald-900" href="/admin/inventory/intake">Mal qəbulu və stok bərpası →</Link>
        <ProductStatistic products={productsQuery.data} loading={productsQuery.isPending} failed={productsQuery.isError} />

        {/* Filter panel */}
        <section className="rounded-3xl border border-emerald-100 bg-white/85 p-4 shadow-xl shadow-emerald-50 backdrop-blur-md md:p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center w-full">
            <Input
              label="Məhsul Axtarışı" name="productSearch"
              value={filters.searchTerm}
              onChange={value => handleFilterChange('searchTerm', value)}
              placeholder="Ad, teq, slug və təsvir üzrə axtar..."
              icon={<Search className="h-4 w-4" />}
              containerClassName="flex-1 min-w-0"
            />
            <Select
              label="Kateqoriya" name="categoryFilter"
              value={filters.categoryId}
              onChange={value => handleFilterChange('categoryId', value)}
              options={[
                { value: '', label: 'Bütün kateqoriyalar' },
                ...categories.map(c => ({ value: c.id, label: c.name })),
              ]}
              icon={<Filter className="h-4 w-4" />}
              className="w-full md:w-64"
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-dashed border-emerald-100 pt-3 text-xs md:text-sm">
            {/* Active / Archived toggle */}
            <div className="inline-flex gap-2 rounded-2xl bg-emerald-50 px-2 py-1 font-medium text-emerald-800 shadow-inner">
              <button
                type="button"
                onClick={() => handleFilterChange('showArchived', false)}
                className={`rounded-xl px-3 py-1 transition ${
                  !filters.showArchived
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                Aktiv ({activeProductCount})
              </button>
              <button
                type="button"
                onClick={() => handleFilterChange('showArchived', true)}
                className={`rounded-xl px-3 py-1 transition ${
                  filters.showArchived
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'text-rose-700 hover:bg-rose-100'
                }`}
              >
                <Archive className="mr-1 inline-block h-3 w-3" />
                Arxivdə ({archivedProductCount})
              </button>
            </div>

            {/* View mode toggle */}
            <div className="ml-auto inline-flex items-center gap-1 rounded-ui bg-ui-tint px-1 py-1 shadow-inner">
              {(['grid', 'list'] as const).map(mode => (
                <button
                  key={mode} type="button" onClick={() => setViewMode(mode)}
                  className={`inline-flex items-center gap-1 rounded-2xl px-2 py-1 text-xs font-semibold transition ${
                    viewMode === mode ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {mode === 'grid' ? <LayoutGrid className="h-4 w-4" /> : <Rows3 className="h-4 w-4" />}
                  {mode === 'grid' ? 'Kartlar' : 'Siyahı'}
                </button>
              ))}
            </div>

            {/* Advanced filter toggle */}
            <button
              type="button"
              onClick={() => setAdvancedOpen(v => !v)}
              className={`inline-flex items-center gap-1 rounded-2xl px-3 py-1.5 text-[11px] font-semibold shadow-inner transition md:text-xs ${
                advancedOpen ? 'bg-emerald-600 text-white' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> Ətraflı filtr
            </button>

            <p className="text-[11px] text-slate-500 md:text-xs">
              Göstərilən:{' '}
              <span className="font-semibold text-slate-900">{filteredProducts.length}</span>
            </p>
          </div>

          {/* Advanced filters */}
          <AnimatePresence initial={false}>
            {advancedOpen && (
              <motion.div
                key="advanced"
                initial={{ opacity: 0, height: 0, y: -6 }}
                animate={{ opacity: 1, height: 'auto', y: 0 }}
                exit={{ opacity: 0, height: 0, y: -6 }}
                transition={{ duration: 0.22 }}
                className="overflow-hidden"
              >
                <div className="mt-4 rounded-2xl border border-ui-line bg-slate-50/80 p-3 text-xs text-slate-700 shadow-inner md:p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <SlidersHorizontal className="h-3.5 w-3.5" /> Ətraflı filtr parametrləri
                    </p>
                    <button
                      type="button"
                      onClick={handleResetAdvanced}
                      className="inline-flex items-center gap-1 rounded-ui-sm bg-ui-surface px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100"
                    >
                      <X className="h-3 w-3" /> Sıfırla
                    </button>
                  </div>

                  <div className="grid gap-3 md:grid-cols-4">
                    {/* Price range */}
                    <div className="space-y-1">
                      <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                        <BadgeDollarSign className="h-3.5 w-3.5 text-emerald-600" /> Qiymət aralığı (AZN)
                      </p>
                      <div className="flex gap-2">
                        {(['minPrice', 'maxPrice'] as const).map(k => (
                          <input
                            key={k} type="number" min={0}
                            className="w-full rounded-ui-sm border border-ui-line bg-ui-surface px-2 py-1 text-[11px] shadow-ui focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                            placeholder={k === 'minPrice' ? 'Min' : 'Max'}
                            value={filters[k]}
                            onChange={e => handleFilterChange(k, e.target.value)}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Stock filter */}
                    <div className="space-y-1">
                      <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                        <Layers className="h-3.5 w-3.5 text-emerald-600" /> Stok statusu
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {([['all','Hamısı'],['in_stock','Stokda'],['low_stock','Az stok'],['out_of_stock','Stoksuz']] as const).map(([v, l]) => (
                          <button
                            key={v} type="button"
                            onClick={() => handleFilterChange('stockFilter', v)}
                            className={`rounded-xl px-2 py-1 text-[11px] font-medium transition ${
                              filters.stockFilter === v
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : 'bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {l}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Discount & rating */}
                    <div className="space-y-1">
                      <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                        <Percent className="h-3.5 w-3.5 text-pink-600" /> Endirim &amp; reytinq
                      </p>
                      <div className="flex flex-col gap-2">
                        <label className="inline-flex items-center gap-1.5 text-[11px]">
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 accent-emerald-600"
                            checked={filters.discountOnly}
                            onChange={e => handleFilterChange('discountOnly', e.target.checked)}
                          />
                          Yalnız endirimdə olanlar
                        </label>
                        <div className="flex items-center gap-1">
                          <Star className="h-3.5 w-3.5 text-amber-500" />
                          <input
                            type="number" min={0} max={5} step={0.1}
                            className="w-full rounded-ui-sm border border-ui-line bg-ui-surface px-2 py-1 text-[11px] shadow-ui"
                            placeholder="Min reytinq (0-5)"
                            value={filters.minRating}
                            onChange={e => handleFilterChange('minRating', e.target.value)}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Sort */}
                    <div className="space-y-1">
                      <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                        <Filter className="h-3.5 w-3.5 text-slate-700" /> Sortlama
                      </p>
                      <select
                        className="w-full rounded-ui-sm border border-ui-line bg-ui-surface px-2 py-1.5 text-[11px] shadow-ui focus:border-emerald-500 focus:outline-none"
                        value={filters.sortKey}
                        onChange={e => handleFilterChange('sortKey', e.target.value as FilterState['sortKey'])}
                      >
                        <option value="newest">Ən yenilər</option>
                        <option value="popular">Ən çox satılan</option>
                        <option value="price_asc">Qiymət: artan</option>
                        <option value="price_desc">Qiymət: azalan</option>
                        <option value="rating">Reytinq</option>
                      </select>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Mobile view-mode + create */}
        <div className="flex items-center justify-between gap-2 md:hidden">
          <div className="inline-flex items-center gap-1 rounded-ui bg-ui-tint px-1 py-1 shadow-inner">
            {(['grid', 'list'] as const).map(mode => (
              <button
                key={mode} type="button" onClick={() => setViewMode(mode)}
                className={`inline-flex items-center gap-1 rounded-2xl px-2 py-1 text-[11px] font-semibold transition ${
                  viewMode === mode ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {mode === 'grid' ? <LayoutGrid className="h-3.5 w-3.5" /> : <Rows3 className="h-3.5 w-3.5" />}
                {mode === 'grid' ? 'Kartlar' : 'Siyahı'}
              </button>
            ))}
          </div>
          <Can permission="products:write"><Button type="button" variant="primary" onClick={handleCreateNew}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> Yeni
          </Button></Can>
        </div>

        {/* ── Toplu əməliyyat paneli ──────────────────────────── */}
        <Can permission="products:archive">{visibleSelectedIds.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="sticky top-[64px] z-20 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-emerald-800/60 bg-emerald-950 px-4 py-2.5 text-white shadow-xl"
          >
            <span className="flex items-center gap-2 text-sm font-bold">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-[11px] font-black">
                {visibleSelectedIds.size}
              </span>
              məhsul seçildi
            </span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectAllFiltered}
                className="rounded-xl bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-100 hover:bg-white/20 transition"
              >
                Hamısını seç ({filteredProducts.length})
              </button>
              <button
                type="button"
                onClick={() => void bulkArchive()}
                disabled={bulkBusy}
                className="rounded-xl bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-amber-950 hover:bg-amber-400 transition disabled:opacity-50"
              >
                {bulkBusy ? 'Gözləyin…' : filters.showArchived ? 'Arxivdən çıxar' : 'Arxivə sal'}
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className="rounded-xl bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-100 hover:bg-white/20 transition"
              >
                Seçimi təmizlə
              </button>
            </div>
          </motion.div>
        )}

        </Can>
        {/* ── PRODUCT GRID / LIST ───────────────────────────────── */}
        <section className="min-h-80">
          {productsQuery.isError && !productsQuery.data ? (
            <div role="alert" className="ui-panel p-6 text-center text-ui-ink">Məhsul siyahısı alınmadı. <button type="button" className="min-h-11 px-3 font-semibold text-ui-brand" onClick={() => void productsQuery.refetch()}>Yenidən yüklə</button></div>
          ) : showSkeleton ? (
            <SkeletonGrid viewMode={viewMode} />
          ) : (
            <motion.div layout>
              <AnimatePresence mode="wait">
                {filteredProducts.length > 0 ? (
                  <motion.div
                    key={`products-${viewMode}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.22 }}
                    className={
                      viewMode === 'grid'
                        ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4'
                        : 'space-y-3'
                    }
                  >
                    <AnimatePresence>
                      {pageProducts.map((p, productIndex) => (
                        <ProductCard
                          key={p.id}
                          p={p}
                          index={productIndex}
                          categoryMap={categoryMap}
                          setEditingProduct={handleEdit}
                          archiveProduct={handleArchiveProduct}
                          unarchiveProduct={handleUnarchiveProduct}
                          deleteProduct={handleDeleteProduct}
                          onDuplicate={handleDuplicate}
                          selected={visibleSelectedIds.has(p.id)}
                          onToggleSelect={toggleSelect}
                          viewMode={viewMode}
                        />
                      ))}
                    </AnimatePresence>
                  </motion.div>
                ) : (
                  <motion.div
                    key="no-results"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="flex flex-col items-center justify-center rounded-ui-lg border border-dashed border-ui-line bg-ui-surface px-6 py-12 text-center shadow-ui"
                  >
                    <AlertTriangle className="mb-4 h-14 w-14 text-amber-500" />
                    <h3 className="mb-2 text-2xl font-bold text-slate-900">Məhsul tapılmadı</h3>
                    <p className="mb-6 max-w-md text-sm text-slate-500">
                      Cari filtrlərə uyğun məhsul yoxdur.
                    </p>
                    <Can permission="products:write"><Button variant="primary" onClick={handleCreateNew}>
                      <Plus className="h-4 w-4" /> Yeni Məhsul Yarat
                    </Button></Can>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
          {filteredProducts.length > 0 && (
            <nav aria-label="Məhsul səhifələri" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-ui border border-ui-line bg-ui-surface p-3">
              <span className="text-xs text-ui-muted">{(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredProducts.length)} / {filteredProducts.length} məhsul</span>
              <label className="flex items-center gap-2 text-xs text-ui-muted">Səhifə ölçüsü
                <select value={pageSize} onChange={event => { setPage(1); setPageSize(Number(event.target.value)); }} className="min-h-11 rounded-ui-sm border border-ui-line bg-ui-surface px-2">
                  {[12, 24, 48].map(size => <option key={size} value={size}>{size}</option>)}
                </select>
              </label>
              <div className="flex items-center gap-2">
                <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="min-h-11 rounded-ui-sm border border-ui-line px-3 text-sm disabled:opacity-40">Əvvəlki</button>
                <span className="text-sm tabular-nums">{currentPage} / {pageCount}</span>
                <button type="button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)} className="min-h-11 rounded-ui-sm border border-ui-line px-3 text-sm disabled:opacity-40">Növbəti</button>
              </div>
            </nav>
          )}
        </section>

        {/* Mobil FAB — sürətli məhsul yaratma */}
        <Can permission="products:write"><button
          type="button"
          onClick={handleCreateNew}
          className="admin-fab"
          aria-label="Yeni məhsul yarat"
        >
          <Plus className="h-5 w-5" />
          Yeni məhsul
        </button></Can>

        {/* Edit modal */}
        <AnimatePresence>
          {editor && (
            <ProductEditModal
              key={editor.mode === 'edit' ? editor.product.id : editor.duplicateOf ? `dup-${editor.duplicateOf.id}` : 'create'}
              initial={editor.mode === 'edit' ? editor.product : editor.duplicateOf ?? null}
              mode={editor.mode}
              open
              onClose={() => setEditor(null)}
            />
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}