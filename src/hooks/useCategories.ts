import { adminRequest, HttpError } from '@/lib/fetch-admin';
// src/hooks/useCategories.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useApp } from '@/lib/store';
import type { Category, ID } from '@/lib/types';

const CATEGORIES_QUERY_KEY = ['categories'];

function categoryList(data: unknown): Category[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    for (const key of ['items', 'categories'] as const) {
      const rows = (data as Record<string, unknown>)[key];
      if (Array.isArray(rows)) return rows;
    }
  }
  throw new Error('Kateqoriya siyahısının formatı yanlışdır.');
}

// ─── FETCH ALL (PUBLIC - storefront üçün) ─────────────────────────
async function fetchCategories(signal?: AbortSignal): Promise<Category[]> {
  const res = await fetch('/api/categories', { signal });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new HttpError(err.error || 'Kateqoriyalar yüklənərkən xəta', res.status);
  }
  const data = await res.json();
  return categoryList(data);
}

// ─── FETCH ALL (ADMIN - bütün kateqoriyalar üçün) ─────────────────
async function fetchAdminCategories(signal?: AbortSignal): Promise<Category[]> {
  const categories: Category[] = [];
  const limit = 100;
  for (let offset = 0; ; offset += limit) {
    const res = await adminRequest(`/api/admin/categories?limit=${limit}&offset=${offset}`, { signal });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new HttpError(data?.error || 'Kateqoriyalar yüklənmədi.', res.status);
    const rows = categoryList(data);
    categories.push(...rows);
    if (!data?.pagination?.hasMore || rows.length === 0) return categories;
  }
}

export function useAdminCategories() {
  const setCategories = useApp((state) => state.setCategories);

  const query = useQuery({
    queryKey: ['admin-categories'],
    queryFn: ({ signal }) => fetchAdminCategories(signal),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });

  useEffect(() => {
    if (query.data) {
      setCategories(query.data);
    }
  }, [query.data, setCategories]);

  return query;
}

export function useCategories() {
  const setCategories = useApp((state) => state.setCategories);

  const query = useQuery({
    queryKey: CATEGORIES_QUERY_KEY,
    queryFn: ({ signal }) => fetchCategories(signal),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    // ❌ SİLİNDİ: onSuccess — TanStack Query v5-də useQuery-nin
    // onSuccess callback-i tamamilə silinib, sükutla ignore olunurdu.
    // Bu, kateqoriyaların store-a HEÇ VAXT yazılmamasının səbəbi idi.
  });

  // ✅ ƏVƏZİNDƏ: useEffect ilə store-u sinxronlaşdırırıq
  // (useProducts.ts-dəki düzgün pattern ilə eyni)
  useEffect(() => {
    if (query.data) {
      setCategories(query.data);
    }
  }, [query.data, setCategories]);

  return query;
}

// ─── FETCH SINGLE ──────────────────────────────────────────────
async function fetchCategory(id: ID): Promise<Category> {
  const res = await fetch(`/api/categories/${id}`);
  if (!res.ok) throw new HttpError('Kateqoriya tapılmadı', res.status);
  return res.json();
}

export function useCategory(id: ID) {
  return useQuery({
    queryKey: [...CATEGORIES_QUERY_KEY, id],
    queryFn: () => fetchCategory(id),
    enabled: !!id,
  });
}

// ─── CREATE ────────────────────────────────────────────────────
async function createCategory(data: Omit<Category, 'id' | 'createdAt' | 'updatedAt'>): Promise<Category> {
  const res = await adminRequest('/api/admin/categories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new HttpError(err.error || 'Kateqoriya yaradılmadı', res.status);
  }
  const result = await res.json();
  return result.category ?? result;
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  const addCategory = useApp((state) => state.addCategory);

  return useMutation({
    mutationFn: createCategory,
    onSuccess: (newCategory) => {
      addCategory(newCategory);
      void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      queryClient.invalidateQueries({ queryKey: CATEGORIES_QUERY_KEY });
    },
  });
}

// ─── UPDATE ────────────────────────────────────────────────────
async function updateCategory({ id, data }: { id: ID; data: Partial<Category> }): Promise<Category> {
  const res = await adminRequest(`/api/admin/categories/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new HttpError(err.error || 'Kateqoriya yenilənmədi', res.status);
  }
  return res.json();
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  const updateCategoryStore = useApp((state) => state.updateCategory);

  return useMutation({
    mutationFn: updateCategory,
    onSuccess: (updated) => {
      updateCategoryStore(updated);
      void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      queryClient.invalidateQueries({ queryKey: CATEGORIES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [...CATEGORIES_QUERY_KEY, updated.id] });
    },
  });
}

// ─── ARCHIVE ────────────────────────────────────────────────────
async function archiveCategory(id: ID): Promise<void> {
  const res = await adminRequest('/api/admin/categories/batch', { method: 'POST', body: { ids: [id], action: 'archive' } });
  if (!res.ok) throw new HttpError('Arxivləşdirmə alınmadı', res.status);
}

export function useArchiveCategory() {
  const queryClient = useQueryClient();
  const archiveCategoryStore = useApp((state) => state.archiveCategory);

  return useMutation({
    mutationFn: archiveCategory,
    onSuccess: (_, id) => {
      archiveCategoryStore(id);
      void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      queryClient.invalidateQueries({ queryKey: CATEGORIES_QUERY_KEY });
    },
  });
}

// ─── UNARCHIVE ──────────────────────────────────────────────────
async function unarchiveCategory(id: ID): Promise<void> {
  const res = await adminRequest('/api/admin/categories/batch', { method: 'POST', body: { ids: [id], action: 'unarchive' } });
  if (!res.ok) throw new HttpError('Arxivdən çıxarma alınmadı', res.status);
}

export function useUnarchiveCategory() {
  const queryClient = useQueryClient();
  const unarchiveCategoryStore = useApp((state) => state.unarchiveCategory);

  return useMutation({
    mutationFn: unarchiveCategory,
    onSuccess: (_, id) => {
      unarchiveCategoryStore(id);
      void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      queryClient.invalidateQueries({ queryKey: CATEGORIES_QUERY_KEY });
    },
  });
}

// ─── DELETE (HARD DELETE) ──────────────────────────────────────
async function deleteCategory(id: ID): Promise<void> {
  const res = await adminRequest(`/api/admin/categories/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new HttpError('Silinmə alınmadı', res.status);
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  const deleteCategoryStore = useApp((state) => state.deleteCategory);

  return useMutation({
    mutationFn: deleteCategory,
    onSuccess: (_, id) => {
      deleteCategoryStore(id);
      void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      queryClient.invalidateQueries({ queryKey: CATEGORIES_QUERY_KEY });
    },
  });
}

// ─── BULK OPERATIONS ──────────────────────────────────────────
async function bulkArchiveCategories(ids: ID[]): Promise<void> {
  const res = await adminRequest('/api/admin/categories/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, action: 'archive' }),
  });
  if (!res.ok) throw new HttpError('Toplu arxivləşdirmə alınmadı', res.status);
}

export function useBulkArchiveCategories() {
  const queryClient = useQueryClient();
  const archiveCategoryStore = useApp((state) => state.archiveCategory);

  return useMutation({
    mutationFn: bulkArchiveCategories,
    onSuccess: (_, ids) => {
      ids.forEach((id) => archiveCategoryStore(id));
      void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      queryClient.invalidateQueries({ queryKey: CATEGORIES_QUERY_KEY });
    },
  });
}

async function bulkDeleteCategories(ids: ID[]): Promise<void> {
  const res = await adminRequest('/api/admin/categories/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, action: 'delete' }),
  });
  if (!res.ok) throw new HttpError('Toplu silinmə alınmadı', res.status);
}

export function useBulkDeleteCategories() {
  const queryClient = useQueryClient();
  const deleteCategoryStore = useApp((state) => state.deleteCategory);

  return useMutation({
    mutationFn: bulkDeleteCategories,
    onSuccess: (_, ids) => {
      ids.forEach((id) => deleteCategoryStore(id));
      void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      queryClient.invalidateQueries({ queryKey: CATEGORIES_QUERY_KEY });
    },
  });
}

// ─── CACHE HELPERS (Dİqqət: bunlar hook deyil, komponent daxilində çağırılmalıdır) ──
export function useInvalidateCategoriesCache() {
  const queryClient = useQueryClient();
  return () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['admin-categories'] }),
    queryClient.invalidateQueries({ queryKey: CATEGORIES_QUERY_KEY }),
  ]);
}

export function useCategoriesCache() {
  const queryClient = useQueryClient();
  return () => queryClient.getQueryData<Category[]>(CATEGORIES_QUERY_KEY);
}