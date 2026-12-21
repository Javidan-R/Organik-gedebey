import { invalidateCommerce } from '@/lib/commerce/query-invalidation';
import { adminFetch, adminRequest, HttpError } from '@/lib/fetch-admin';
// src/hooks/useProducts.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useApp } from '@/lib/store';
import type { Product } from '@/types/products';
import { ID } from '@/lib/types';
import { useEffect } from 'react';

const PRODUCTS_QUERY_KEY = ['admin', 'products'];
// src/hooks/useProducts.ts – sanitizeNulls safe, deep recursion yox

export function sanitizeNulls<T extends object>(obj: T, maxDepth = 20): T {
  const ancestors = new WeakSet<object>();
  function clean(value: unknown, depth: number): unknown {
    if (value == null || typeof value !== 'object') return value;
    if (value instanceof Date) return value.toISOString();
    if (depth > maxDepth || ancestors.has(value)) throw new Error('Məhsul məlumatının strukturu düzgün deyil');
    ancestors.add(value);
    const result = Array.isArray(value) ? value.map(v => clean(v, depth + 1))
      : Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).map(([k, v]) => [k, clean(v, depth + 1)]));
    ancestors.delete(value);
    return result;
  }
  return clean(obj, 0) as T;
}

// ─── FETCH ALL (Admin endpoint-i) ───────────────────────────────
async function fetchProducts(signal?: AbortSignal): Promise<Product[]> {
  const items: Product[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const res = await adminRequest(`/api/admin/products?page=${page}&limit=100&statistics=false`, { cache: 'no-store', signal });
    if (!res.ok) throw new HttpError('Məhsullar yüklənərkən xəta', res.status);
    const data = await res.json();
    items.push(...(data.products ?? []));
    totalPages = Math.min(10000, Math.max(1, Number(data.pagination?.totalPages) || 1));
    page++;
  } while (page <= totalPages);
  return items;
}

export function useProducts() {
  const setProducts = useApp((state) => state.setProducts);
  const query = useQuery({
    queryKey: PRODUCTS_QUERY_KEY,
    queryFn: ({ signal }) => fetchProducts(signal),
  });

  useEffect(() => {
    if (query.data) setProducts(query.data);
  }, [query.data, setProducts]);

  return query;
}

// ─── FETCH SINGLE ──────────────────────────────────────────────
async function fetchProduct(id: ID, signal?: AbortSignal): Promise<Product> {
  const res = await adminRequest(`/api/admin/products/${id}`, { signal });
  if (!res.ok) throw new HttpError('Məhsul tapılmadı', res.status);
  const data = await res.json();
  return data.product ?? data;
}

export function useProduct(id: ID) {
  return useQuery({
    queryKey: [...PRODUCTS_QUERY_KEY, id],
    queryFn: ({ signal }) => fetchProduct(id, signal),
    enabled: !!id,
  });
}

async function saveProduct(url: string, method: 'POST' | 'PATCH', data: Partial<Product>) {
  try {
    const result = await adminFetch<{ product?: Product }>(url, { method, body: sanitizeNulls(data) });
    if (!result?.product) throw new Error('Server saxlanmış məhsulu qaytarmadı');
    return result.product;
  } catch (error) {
    if (!(error instanceof HttpError) || !Array.isArray(error.details)) throw error;
    const details = error.details.flatMap(detail =>
      detail && typeof detail === 'object' && typeof detail.message === 'string'
        ? [`${Array.isArray(detail.path) ? detail.path.join('.') : detail.path ?? ''}: ${detail.message}`]
        : []);
    if (!details.length) throw error;
    throw new HttpError(`${error.message} (${details.join(', ')})`, error.status, error.details);
  }
}

// ─── CREATE ────────────────────────────────────────────────────
async function createProduct(product: Product): Promise<Product> {
  return saveProduct('/api/admin/products', 'POST', product);
}

export function useCreateProduct() {
  const queryClient = useQueryClient();
  const addProduct = useApp((state) => state.addProduct);
  return useMutation({
    mutationFn: createProduct,
    onSuccess: (newProduct) => {
      addProduct(newProduct);
      return invalidateCommerce(queryClient);
    },
  });
}

// ─── UPDATE ────────────────────────────────────────────────────
async function updateProduct({
  id,
  data,
}: {
  id: ID;
  data: Partial<Product>;
}): Promise<Product> {
  return saveProduct(`/api/admin/products/${id}`, 'PATCH', data);
}

export function useUpdateProduct() {
  const queryClient = useQueryClient();
  const updateProductStore = useApp((state) => state.updateProduct);
  return useMutation({
    mutationFn: updateProduct,
    onSuccess: (updated) => {
      updateProductStore(updated);
      return invalidateCommerce(queryClient);
    },
  });
}

// ─── ARCHIVE / UNARCHIVE ──────────────────────────────────────
async function archiveProduct(id: ID): Promise<void> {
  const res = await adminRequest(`/api/products/${id}/archive`, {
    method: 'PATCH',
  });
  if (!res.ok) throw new HttpError('Arxivləşdirmə alınmadı', res.status);
}
export function useArchiveProduct() {
  const queryClient = useQueryClient();
  const archive = useApp((state) => state.archiveProduct);
  return useMutation({
    mutationFn: archiveProduct,
    onSuccess: (_, id) => {
      archive(id);
      return invalidateCommerce(queryClient);
    },
  });
}

async function unarchiveProduct(id: ID): Promise<void> {
  const res = await adminRequest(`/api/products/${id}/unarchive`, {
    method: 'PATCH',
  });
  if (!res.ok) throw new HttpError('Arxivdən çıxarma alınmadı', res.status);
}
export function useUnarchiveProduct() {
  const queryClient = useQueryClient();
  const unarchive = useApp((state) => state.unarchiveProduct);
  return useMutation({
    mutationFn: unarchiveProduct,
    onSuccess: (_, id) => {
      unarchive(id);
      return invalidateCommerce(queryClient);
    },
  });
}

// ─── DELETE ────────────────────────────────────────────────────
async function deleteProduct(id: ID): Promise<void> {
  const res = await adminRequest(`/api/admin/products/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new HttpError('Silinmə alınmadı', res.status);
}
export function useDeleteProduct() {
  const queryClient = useQueryClient();
  const deleteLocal = useApp((state) => state.deleteProduct);
  return useMutation({
    mutationFn: deleteProduct,
    onSuccess: (_, id) => {
      deleteLocal(id);
      return invalidateCommerce(queryClient);
    },
  });
}