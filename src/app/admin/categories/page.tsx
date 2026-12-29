'use client';

import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Search, ChevronDown, ChevronUp, Package, Star, Archive, FolderTree, Plus } from 'lucide-react';
import { CategoryTree } from '@/components/admin/categories/CategoryTree';
import { CategoryFormModal } from '@/components/admin/categories/CategoryFormModal';
import { ConfirmDialog } from '@/components/admin/categories/ConfirmDialog';
import { adminFetch } from '@/lib/fetch-admin';
import type { Category, CategoryTree as Tree } from '@/types/category';

/** Axtarış: uyğun node + uyğun nəslə malik valideynlər saxlanılır */
function filterTree(nodes: Tree[], term: string): Tree[] {
  const t = term.trim().toLowerCase();
  if (!t) return nodes;
  const out: Tree[] = [];
  for (const node of nodes) {
    const children = filterTree(node.children ?? [], t);
    const self =
      node.name.toLowerCase().includes(t) ||
      node.slug.toLowerCase().includes(t) ||
      (node.description ?? '').toLowerCase().includes(t);
    if (self || children.length > 0) {
      out.push({ ...node, children });
    }
  }
  return out;
}

function collectParentIds(nodes: Tree[], into = new Set<string>()): Set<string> {
  for (const node of nodes) {
    if (node.children?.length) {
      into.add(node.id);
      collectParentIds(node.children, into);
    }
  }
  return into;
}

export default function CategoriesPage() {
  const [editor, setEditor] = useState<{ category?: Category } | null>(null);
  const [action, setAction] = useState<{ category: Category; remove: boolean } | null>(null);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const cache = useQueryClient();
  const tree = useQuery({
    queryKey: ['admin-category-tree'],
    queryFn: ({ signal }) => adminFetch<{ tree: Tree[] }>('/api/admin/categories/tree?includeArchived=true', { signal }),
  });

  const allCategories = useMemo(() => tree.data?.tree ?? [], [tree.data]);
  const visibleTree = useMemo(() => filterTree(allCategories, search), [allCategories, search]);

  const stats = useMemo(() => {
    let total = 0, active = 0, archived = 0, featured = 0, products = 0;
    const walk = (nodes: Tree[]) => {
      for (const n of nodes) {
        total++;
        if (n.archived) archived++; else active++;
        if (n.isFeatured) featured++;
        products += n.productsCount ?? n._count?.products ?? 0;
        walk(n.children ?? []);
      }
    };
    walk(allCategories);
    return { total, active, archived, featured, products };
  }, [allCategories]);

  const parentIds = useMemo(() => collectParentIds(allCategories), [allCategories]);
  // Axtarış aktivdirsə nəticələrin görünməsi üçün ağacın bütün
  // valideynləri avtomatik açılır — əks halda dərin node-lar gizli qalır.
  const effectiveExpandedIds = useMemo(
    () => (search.trim() ? collectParentIds(visibleTree) : expandedIds),
    [search, visibleTree, expandedIds]
  );

  async function refresh() {
    await Promise.all(['admin-category-tree', 'admin-categories', 'categories'].map((key) =>
      cache.invalidateQueries({ queryKey: [key] })
    ));
  }

  return (
    <section className="space-y-5">
      <header className="admin-movement-hero flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-950 p-4 text-white sm:p-6">
        <div>
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-200">
            <FolderTree className="h-4 w-4" /> Kataloq strukturu
          </p>
          <h1 className="mt-1 text-xl font-black sm:text-2xl">Kateqoriyalar</h1>
          <p className="mt-1 text-xs text-emerald-200/80 sm:text-sm">
            {stats.total} kateqoriya · {stats.products} məhsul bağlantısı
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditor({})}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-bold text-emerald-950 transition hover:bg-emerald-300"
        >
          <Plus className="h-4 w-4" /> Kateqoriya əlavə et
        </button>
      </header>

      {/* Stat kartları */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Cəmi', value: stats.total, icon: Package, cls: 'text-slate-700 bg-slate-100' },
          { label: 'Aktiv', value: stats.active, icon: Package, cls: 'text-emerald-700 bg-emerald-50' },
          { label: 'Önə çıxan', value: stats.featured, icon: Star, cls: 'text-amber-600 bg-amber-50' },
          { label: 'Arxivdə', value: stats.archived, icon: Archive, cls: 'text-slate-500 bg-slate-100' },
        ].map(({ label, value, icon: Icon, cls }) => (
          <div key={label} className="flex items-center gap-3 rounded-xl border border-ui-line bg-ui-surface px-4 py-3">
            <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${cls}`}>
              <Icon className="h-4 w-4" />
            </span>
            <div>
              <p className="text-lg font-bold text-slate-900 leading-none">{value}</p>
              <p className="text-[11px] text-slate-500 mt-1">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Axtarış + expand idarəetməsi */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kateqoriya axtar (ad, slug, təsvir)..."
            className="w-full rounded-xl border border-ui-line bg-ui-surface py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
        </div>
        {parentIds.size > 0 && (
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setExpandedIds(new Set(parentIds))}
              className="inline-flex items-center gap-1 rounded-lg border border-ui-line px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <ChevronDown className="h-3.5 w-3.5" /> Hamısını aç
            </button>
            <button
              type="button"
              onClick={() => setExpandedIds(new Set())}
              className="inline-flex items-center gap-1 rounded-lg border border-ui-line px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <ChevronUp className="h-3.5 w-3.5" /> Hamısını bağla
            </button>
          </div>
        )}
      </div>

      {tree.isError && <p role="alert">Kateqoriyalar yüklənmədi. <button className="underline" onClick={() => void tree.refetch()}>Yenidən yoxla</button></p>}
      {feedback && <p role="alert">{feedback}</p>}
      {tree.isSuccess && allCategories.length === 0 && <p>Kateqoriya əlavə edilməyib.</p>}
      {tree.isSuccess && allCategories.length > 0 && visibleTree.length === 0 && (
        <p className="rounded-xl border border-dashed border-ui-line p-8 text-center text-sm text-slate-500">
          «{search}» üzrə kateqoriya tapılmadı.
        </p>
      )}
      <CategoryTree
        categories={visibleTree}
        isLoading={tree.isPending}
        expandedIds={effectiveExpandedIds}
        onExpandedIdsChange={setExpandedIds}
        onEdit={(category) => setEditor({ category })}
        onArchive={(category) => setAction({ category, remove: false })}
        onDelete={(category) => setAction({ category, remove: true })}
        onReorder={async (items) => {
          try {
            await adminFetch('/api/admin/categories/reorder', { method: 'POST', body: { items } });
          } catch (error) {
            setFeedback(error instanceof Error ? error.message : 'Sıralama saxlanmadı.');
            throw error;
          } finally {
            await refresh();
          }
        }}
      />
      <CategoryFormModal open={editor !== null} mode={editor?.category ? 'edit' : 'create'} initialData={editor?.category} onClose={() => setEditor(null)} onSave={async (data) => {
        const category = editor?.category;
        try {
          await adminFetch(category ? `/api/admin/categories/${category.id}` : '/api/admin/categories', {
            method: category ? 'PUT' : 'POST',
            body: { ...data, slug: data.slug || undefined, imageUrl: data.imageUrl || null, imageId: data.imageId || null },
          });
          setEditor(null);
          await refresh();
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Kateqoriya saxlanmadı.');
        }
      }} />
      <ConfirmDialog open={action !== null} pending={busy} mode={action?.remove ? 'danger' : 'default'} title={action?.remove ? 'Kateqoriyanı həmişəlik sil' : 'Kateqoriyanın arxiv vəziyyətini dəyiş'} description={action?.category.name ?? ''} onClose={() => { if (!busy) setAction(null); }} onConfirm={async () => {
        if (!action || busy) return;
        setBusy(true);
        setFeedback('');
        try {
          if (action.remove) await adminFetch(`/api/admin/categories/${action.category.id}?permanent=true`, { method: 'DELETE' });
          else await adminFetch('/api/admin/categories/batch', { method: 'POST', body: { ids: [action.category.id], action: action.category.archived ? 'unarchive' : 'archive' } });
          await refresh();
        } catch (error) {
          setFeedback(error instanceof Error ? error.message : 'Əməliyyat tamamlanmadı.');
        } finally {
          setAction(null);
          setBusy(false);
        }
      }} />
    </section>
  );
}
