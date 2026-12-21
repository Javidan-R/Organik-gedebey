'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { CategoryTree } from '@/components/admin/categories/CategoryTree';
import { CategoryFormModal } from '@/components/admin/categories/CategoryFormModal';
import { ConfirmDialog } from '@/components/admin/categories/ConfirmDialog';
import { adminFetch } from '@/lib/fetch-admin';
import type { Category, CategoryTree as Tree } from '@/types/category';

export default function CategoriesPage() {
  const [editor, setEditor] = useState<{ category?: Category } | null>(null);
  const [action, setAction] = useState<{ category: Category; remove: boolean } | null>(null);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const cache = useQueryClient();
  const tree = useQuery({
    queryKey: ['admin-category-tree'],
    queryFn: ({ signal }) => adminFetch<{ tree: Tree[] }>('/api/admin/categories/tree?includeArchived=true', { signal }),
  });

  async function refresh() {
    await Promise.all(['admin-category-tree', 'admin-categories', 'categories'].map((key) =>
      cache.invalidateQueries({ queryKey: [key] })
    ));
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Kateqoriyalar</h1>
        <button className="rounded-xl bg-emerald-700 px-4 py-2 text-white" onClick={() => setEditor({})}>Kateqoriya əlavə et</button>
      </div>
      {tree.isError && <p role="alert">Kateqoriyalar yüklənmədi. <button className="underline" onClick={() => void tree.refetch()}>Yenidən yoxla</button></p>}
      {feedback && <p role="alert">{feedback}</p>}
      {tree.isSuccess && tree.data.tree.length === 0 && <p>Kateqoriya əlavə edilməyib.</p>}
      <CategoryTree
        categories={tree.data?.tree ?? []}
        isLoading={tree.isPending}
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
