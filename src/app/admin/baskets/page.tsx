// src/app/admin/baskets/page.tsx
'use client';

import { useMemo, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Search, 
  LayoutGrid,
  Rows3,
  SlidersHorizontal,
  PackageSearch,
  BarChart3,
  Layers,
  ShoppingBasket,
  Check,
  Archive,
  ArchiveRestore,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/atoms/button';
import { Input } from '@/components/atoms/input';
import { Select } from '@/components/atoms/select';
import TableTemplatesManager from '@/components/admin/baskets/TableTemplatesManager';
import { useAdminCategories } from '@/hooks/useCategories';
import { useProducts } from '@/hooks/useProducts';
import '@/components/admin/baskets/basket-studio.css';
import BasketCard from '@/components/admin/baskets/BasketCard';
import BasketEditModal from '@/components/admin/baskets/BasketEditModal';
import { SkeletonGrid } from '@/components/admin/molecules/SkeletonGrid';
import type { Basket, FilterState } from '@/types/basket';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
  useAdminBaskets,
  useCreateBasket,
  useUpdateBasket,
  useArchiveBasket,
  useUnarchiveBasket,
  useDeleteBasket,
} from '@/hooks/useBaskets';

// ═══════════════════════════════════════════════════════════════
// Köməkçi: filtrləmə funksiyası
// ═══════════════════════════════════════════════════════════════
function applyFiltersAndSort(
  baskets: Basket[],
  filters: FilterState
): Basket[] {
  let result = [...baskets];

  // Stok filtri
  if (filters.stockFilter !== 'all') {
    result = result.filter((b) => {
      const stock = b.stock || 0;
      if (filters.stockFilter === 'in_stock') return stock > 0;
      if (filters.stockFilter === 'low_stock')
        return stock > 0 && stock < 10;
      if (filters.stockFilter === 'out_of_stock') return stock === 0;
      return true;
    });
  }

  // Yalnız endirimlilər
  if (filters.discountOnly) {
    result = result.filter((b) => Number(b.discount ?? 0) > 0);
  }

  // Sıralama
  const sortFn = {
    price_asc: (a: Basket, b: Basket) =>
      (Number(a.variants?.[0]?.price) ?? 0) -
      (Number(b.variants?.[0]?.price) ?? 0),
    price_desc: (a: Basket, b: Basket) =>
      (Number(b.variants?.[0]?.price) ?? 0) -
      (Number(a.variants?.[0]?.price) ?? 0),
    name: (a: Basket, b: Basket) => a.name.localeCompare(b.name),
    newest: (a: Basket, b: Basket) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  }[filters.sortKey];

  if (sortFn) {
    result.sort(sortFn);
  }

  return result;
}

// ═══════════════════════════════════════════════════════════════
// Əsas Komponent
// ═══════════════════════════════════════════════════════════════
export default function AdminBaskets() {
  const [workspace, setWorkspace] = useState<'baskets' | 'tables'>('baskets');
  useProducts();
  useAdminCategories();
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [editingBasket, setEditingBasket] = useState<Basket | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Filtlər
  const [filters, setFilters] = useState<FilterState>({
    searchTerm: '',
    type: '',
    showArchived: false,
    stockFilter: 'all',
    discountOnly: false,
    sortKey: 'newest',
  });

  // React Query hook-ları
  const {
    data: queryResult,
    isLoading,
    isError,
    error: queryError,
    refetch,
  } = useAdminBaskets(filters);

  const createBasket = useCreateBasket();
  const updateBasket = useUpdateBasket();
  const archiveBasketMutation = useArchiveBasket();
  const unarchiveBasketMutation = useUnarchiveBasket();
  const deleteBasketMutation = useDeleteBasket();

  // Basket məlumatlarını state-ə çəkirik (React Query cache-dən)
  const baskets = useMemo(() => queryResult?.baskets || [], [queryResult]);

  // Filtrlənmiş və sıralanmış basketlər
  const filteredBaskets = useMemo(
    () => applyFiltersAndSort(baskets, filters),
    [baskets, filters]
  );

  const activeCount = baskets.filter((b) => !b.archived).length;
  const archivedCount = baskets.filter((b) => b.archived).length;

  // ══════════════════════════════════════════════════════
  // Bulk seçim
  // ══════════════════════════════════════════════════════
  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const allFilteredSelected =
    filteredBaskets.length > 0 &&
    filteredBaskets.every((b) => selectedIds.has(b.id));

  const toggleSelectAll = useCallback(() => {
    setSelectedIds((prev) => {
      if (filteredBaskets.every((b) => prev.has(b.id))) {
        const next = new Set(prev);
        filteredBaskets.forEach((b) => next.delete(b.id));
        return next;
      }
      const next = new Set(prev);
      filteredBaskets.forEach((b) => next.add(b.id));
      return next;
    });
  }, [filteredBaskets]);

  // Seçim filtr dəyişəndə saxlanılır — bulk əməliyyatlar görünməyənləri də əhatə edə bilər

  const runBulk = useCallback(
    async (action: 'archive' | 'unarchive' | 'delete') => {
      const ids = [...selectedIds];
      if (ids.length === 0) return;
      if (action === 'delete' && !confirm(`${ids.length} səbəti silmək istədiyinizə əminsiniz? Bu əməliyyat geri qayıdılmazdır.`)) return;
      const mutation =
        action === 'archive'
          ? archiveBasketMutation
          : action === 'unarchive'
            ? unarchiveBasketMutation
            : deleteBasketMutation;
      let ok = 0;
      let fail = 0;
      for (const id of ids) {
        try {
          await mutation.mutateAsync(id);
          ok++;
        } catch {
          fail++;
        }
      }
      const labels = { archive: 'arxivləşdirildi', unarchive: 'arxivdən çıxarıldı', delete: 'silindi' };
      if (fail === 0) toast.success(`${ok} səbət ${labels[action]}`);
      else toast.error(`${ok} uğurlu, ${fail} uğursuz`);
      setSelectedIds(new Set());
      refetch();
    },
    [selectedIds, archiveBasketMutation, unarchiveBasketMutation, deleteBasketMutation, refetch]
  );

  // ══════════════════════════════════════════════════════
  // Handler-lar
  // ══════════════════════════════════════════════════════

  const handleSave = useCallback(
    async (basketData: Partial<Basket>) => {
      try {
        if (editingBasket?.id && editingBasket.id !== '') {
          // Update mövcud basket
          await updateBasket.mutateAsync({
            id: editingBasket.id,
            data: basketData,
          });
          toast.success('Səbət yeniləndi');
        } else {
          // Yeni basket yarat
          await createBasket.mutateAsync(basketData);
          toast.success('Səbət yaradıldı');
        }
        // Modalı bağla və siyahını yenilə
        setEditingBasket(null);
        refetch();
      } catch (error) {
        toast.error(error instanceof Error && error.message ? error.message : 'Xəta baş verdi');
        throw error; // Modalın bağlanmaması üçün
      }
    },
    [editingBasket, createBasket, updateBasket, refetch]
  );

  const handleArchive = useCallback(
    async (id: string) => {
      try {
        await archiveBasketMutation.mutateAsync(id);
        toast.success('Səbət arxivləşdirildi');
      } catch (error) {
        toast.error(error instanceof Error && error.message ? error.message : 'Arxivləşdirmə alınmadı');
      }
    },
    [archiveBasketMutation]
  );

  const handleUnarchive = useCallback(
    async (id: string) => {
      try {
        await unarchiveBasketMutation.mutateAsync(id);
        toast.success('Səbət arxivdən çıxarıldı');
      } catch (error) {
        toast.error(error instanceof Error && error.message ? error.message : 'Arxivdən çıxarma alınmadı');
      }
    },
    [unarchiveBasketMutation]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      if (
        !confirm(
          'Səbəti silmək istədiyinizə əminsiniz? Bu əməliyyat geri qayıdılmazdır.'
        )
      )
        return;
      try {
        await deleteBasketMutation.mutateAsync(id);
        toast.success('Səbət silindi');
      } catch (error) {
        toast.error(error instanceof Error && error.message ? error.message : 'Silinmə alınmadı');
      }
    },
    [deleteBasketMutation]
  );

  // ══════════════════════════════════════════════════════
  // UI
  // ══════════════════════════════════════════════════════
  return (
    <div className="basket-admin-workspace">
      {/* ─── Header ──────────────────────────── */}
      <div className="sticky top-0 z-30 border-b border-emerald-100/50 bg-white/70 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 py-4 md:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="studio-kicker">KATALOQ / SƏBƏT STUDİYASI</span>
              <h1 className="text-2xl font-bold text-gray-900 mt-1">Səbətlər və süfrə seçimləri</h1>
              <p className="text-sm text-gray-600 mt-1">
                Hazır paketlər, məhsul tərkibi və ana səhifə süfrələri bir yerdə.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/admin/baskets/analytics">
                <Button variant="secondary">
                  <BarChart3 className="w-4 h-4 mr-2" /> Analitik
                </Button>
              </Link>
              <Button
                onClick={() =>
                  setEditingBasket({
                    id: '', createdAt: '', updatedAt: '',
                    name: '',
                    slug: '',
                    type: 'custom',
                    description: '',
                    isActive: true,
                    archived: false,
                    stock: 0,
                    discount: 0,
                    })
                }
              >
                <Plus className="w-4 h-4 mr-2" /> Yeni Səbət
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Filter Panel ───────────────────── */}
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-6">
        <nav className="basket-workspace-nav" aria-label="Səbət idarəetməsi">
          <button type="button" aria-pressed={workspace === 'baskets'} onClick={() => setWorkspace('baskets')}><ShoppingBasket size={17} /> Hazır səbətlər <span>{baskets.length}</span></button>
          <button type="button" aria-pressed={workspace === 'tables'} onClick={() => setWorkspace('tables')}><Layers size={17} /> Ana səhifə süfrələri</button>
        </nav>
        {workspace === 'tables' ? <TableTemplatesManager /> : <>
        <div className="basket-workspace-stats">
          <div><span>Yüklənən səbətlər</span><b>{baskets.length}</b><small>Cari seçim üzrə kataloq</small></div>
          <div><span>Vitrinə açıq</span><b>{baskets.filter(b => !b.archived && b.isActive).length}</b><small>Aktiv və arxivdə olmayan</small></div>
          <div><span>Stokda azalan</span><b>{baskets.filter(b => (b.stock || 0) > 0 && (b.stock || 0) < 10).length}</b><small>10 ədəddən az qalan</small></div>
          <div><span>Tərkibi hazırlanmalı</span><b>{baskets.filter(b => !b.products?.length).length}</b><small>Kataloq məhsulu əlavə edin</small></div>
        </div>
        <div className="mb-8 overflow-hidden rounded-2xl border border-emerald-100/50 bg-white/80 shadow-lg backdrop-blur-sm">
          <div className="p-5">
            <div className="flex flex-col gap-4 md:flex-row">
              <Input
                label="Axtarış"
                name="search"
                value={filters.searchTerm}
                onChange={(v) =>
                  setFilters((prev) => ({ ...prev, searchTerm: v }))
                }
                placeholder="Ad, təsvir, şüar..."
                icon={<Search className="h-4 w-4" />}
                className="flex-1"
              />
              <Select
                label="Növ"
                name="type"
                value={filters.type}
                onChange={(v) =>
                  setFilters((prev) => ({ ...prev, type: v }))
                }
                options={[
                  { value: '', label: 'Bütün növlər' },
                  { value: 'gence', label: '🌅 Səhər' },
                  { value: 'gedebey', label: '🏔 Gədəbəy' },
                  { value: 'sheki', label: '🏛 Şəki' },
                  { value: 'lenkaran', label: '🌊 Lənkəran' },
                  { value: 'ramazan', label: '🌙 Ramazan' },
                  { value: 'custom', label: '✨ Xüsusi' },
                ]}
                className="w-56"
              />
              <div className="flex items-end gap-2">
                <Button
                  variant="soft"
                  onClick={() => setAdvancedOpen(!advancedOpen)}
                  className="flex items-center gap-1"
                >
                  <SlidersHorizontal className="h-4 w-4" /> Ətraflı
                </Button>
                <div className="flex overflow-hidden rounded-lg border border-ui-line bg-ui-surface">
                  <button
                    aria-label="Kart görünüşü" aria-pressed={viewMode === 'grid'}
                    onClick={() => setViewMode('grid')}
                    className={`p-2 transition ${
                      viewMode === 'grid'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    aria-label="Siyahı görünüşü" aria-pressed={viewMode === 'list'}
                    onClick={() => setViewMode('list')}
                    className={`p-2 transition ${
                      viewMode === 'list'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    <Rows3 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* ─── Ətraflı Filtlər ────────────── */}
            <AnimatePresence>
              {advancedOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-5 overflow-hidden"
                >
                  <div className="grid gap-5 border-t border-emerald-100 pt-5 md:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-sm font-semibold text-slate-700">
                        Stok vəziyyəti
                      </label>
                      <select
                        value={filters.stockFilter}
                        onChange={event => {
                          const value = event.currentTarget.value;
                          if (value === 'all' || value === 'in_stock' || value === 'low_stock' || value === 'out_of_stock') setFilters(previous => ({ ...previous, stockFilter: value }));
                        }}
                        className="w-full rounded-ui-sm border border-ui-line bg-ui-surface p-2.5 text-sm shadow-ui focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="all">Hamısı</option>
                        <option value="in_stock">Stokda var</option>
                        <option value="low_stock">Az stok (&lt;10)</option>
                        <option value="out_of_stock">Stokda yoxdur</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        id="discountOnly"
                        checked={filters.discountOnly}
                        onChange={(e) =>
                          setFilters((prev) => ({
                            ...prev,
                            discountOnly: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <label
                        htmlFor="discountOnly"
                        className="text-sm font-medium text-slate-700"
                      >
                        Yalnız endirimlilər
                      </label>
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-semibold text-slate-700">
                        Sırala
                      </label>
                      <select
                        value={filters.sortKey}
                        onChange={event => {
                          const value = event.currentTarget.value;
                          if (value === 'newest' || value === 'price_asc' || value === 'price_desc' || value === 'name') setFilters(previous => ({ ...previous, sortKey: value }));
                        }}
                        className="w-full rounded-ui-sm border border-ui-line bg-ui-surface p-2.5 text-sm shadow-ui focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="newest">Ən yeni</option>
                        <option value="price_asc">Qiymət (artan)</option>
                        <option value="price_desc">Qiymət (azalan)</option>
                        <option value="name">Ad (A-Z)</option>
                      </select>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 mb-5 text-xs text-slate-500">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={toggleSelectAll}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>{filteredBaskets.length} səbət göstərilir</span>
          </label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={filters.showArchived} onChange={e => setFilters(prev => ({ ...prev, showArchived: e.target.checked }))} /> Arxivdə olanları göstər</label>
        </div>

        {/* ─── Bulk əməliyyat paneli ─────────── */}
        <AnimatePresence>
          {selectedIds.size > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.98 }}
              className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border-2 border-emerald-700/30 bg-emerald-950 px-4 py-3 text-white shadow-xl shadow-emerald-950/20"
            >
              <span className="text-xs font-black uppercase tracking-wider">
                {selectedIds.size} səbət seçildi
              </span>
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => runBulk('archive')}
                  className="flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3.5 py-2 text-[11px] font-black uppercase tracking-wider transition"
                >
                  <Archive className="w-3.5 h-3.5" /> Arxivlə
                </button>
                <button
                  type="button"
                  onClick={() => runBulk('unarchive')}
                  className="flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3.5 py-2 text-[11px] font-black uppercase tracking-wider transition"
                >
                  <ArchiveRestore className="w-3.5 h-3.5" /> Arxivdən çıxar
                </button>
                <button
                  type="button"
                  onClick={() => runBulk('delete')}
                  className="flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-3.5 py-2 text-[11px] font-black uppercase tracking-wider transition"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Sil
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  aria-label="Seçimi təmizlə"
                  className="rounded-xl bg-white/10 hover:bg-white/20 p-2 transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── Məzmun ───────────────────────── */}
        {isLoading ? (
          <SkeletonGrid viewMode={viewMode} />
        ) : isError ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-red-200 bg-red-50/60 p-12 text-center">
            <PackageSearch className="h-16 w-16 text-red-300" />
            <h3 className="mt-4 text-xl font-semibold text-red-800">
              Məlumat yüklənərkən xəta baş verdi
            </h3>
            <p className="mt-1 text-sm text-red-600">
              {(queryError instanceof Error ? queryError.message : undefined) ||
                'Server cavab vermir. Yenidən cəhd edin.'}
            </p>
            <Button
              variant="secondary"
              onClick={() => refetch()}
              className="mt-6"
            >
              Yenidən cəhd et
            </Button>
          </div>
        ) : filteredBaskets.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-emerald-200 bg-white/60 p-12 text-center">
            <PackageSearch className="h-16 w-16 text-emerald-300" />
            <h3 className="mt-4 text-xl font-semibold text-slate-800">
              Heç bir səbət tapılmadı
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Filtirləri dəyişdirin və ya yeni səbət yaradın.
            </p>
            <Button
              variant="primary"
              onClick={() =>
                setEditingBasket({
                  id: '', createdAt: '', updatedAt: '',
                  name: '',
                  slug: '',
                  type: 'custom',
                  description: '',
                  isActive: true,
                  archived: false,
                  stock: 0,
                  discount: 0,
                  })
              }
              className="mt-6"
            >
              <Plus className="h-4 w-4" /> Yeni səbət
            </Button>
          </div>
        ) : (
          <div
            className={
              viewMode === 'grid'
                ? 'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3'
                : 'space-y-4'
            }
          >
            {filteredBaskets.map((basket) => (
              <div key={basket.id} className="relative">
                <button
                  type="button"
                  onClick={() => toggleSelect(basket.id)}
                  aria-label={selectedIds.has(basket.id) ? 'Seçimi ləğv et' : 'Səbəti seç'}
                  aria-pressed={selectedIds.has(basket.id)}
                  className={`absolute top-3 right-3 z-20 flex h-6 w-6 items-center justify-center rounded-full border-2 shadow-md transition-all ${
                    selectedIds.has(basket.id)
                      ? 'border-emerald-700 bg-emerald-700 text-white scale-110'
                      : 'border-slate-300 bg-white/90 text-transparent hover:border-emerald-500 hover:text-emerald-600'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={3.5} />
                </button>
                <BasketCard
                  basket={basket}
                  onEdit={setEditingBasket}
                  onArchive={handleArchive}
                  onUnarchive={handleUnarchive}
                  onDelete={handleDelete}
                  viewMode={viewMode}
                />
              </div>
            ))}
          </div>
        )}
        </>}
      </main>

      {/* ─── Edit Modal ─────────────────────── */}
      <AnimatePresence>
        {editingBasket && (
          <BasketEditModal
            open={editingBasket !== null}
            basket={editingBasket}
            onClose={() => setEditingBasket(null)}
            onSave={handleSave}
          />
        )}
      </AnimatePresence>
    </div>
  );
}