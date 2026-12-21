'use client';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';

export interface CartItem {
  id: string;
  productId: string;
  variantId?: string | null;
  quantity: number;
  name: string;
  price: number;
  image: string;
}
export interface Cart { items: CartItem[]; total: number; itemCount: number }
type LineSelection = { productId: string; variantId?: string; itemId?: string };

/** Server cart adapter. The item UUID identifies a line, including its variant. */
export function useOptimisticCart() {
  const queryClient = useQueryClient();
  const key = ['cart'];
  const { data: cart, isLoading, error } = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/cart', { signal, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Səbət yüklənmədi');
      return data as Cart;
    },
  });
  const lineId = (selection: LineSelection) => {
    if (selection.itemId) return selection.itemId;
    const matches = (queryClient.getQueryData<Cart>(key)?.items ?? []).filter(i =>
      i.productId === selection.productId && (!selection.variantId || i.variantId === selection.variantId));
    if (matches.length !== 1) throw new Error('Səbət bəndi və variantı dəqiq seçilməlidir');
    return matches[0].id;
  };
  const mutation = useMutation({
    mutationKey: key,
    scope: { id: 'server-cart' },
    mutationFn: async (action: { method: string; id?: string; body?: unknown }) => {
      const response = await fetch(`/api/cart${action.id ? `?itemId=${encodeURIComponent(action.id)}` : ''}`, {
        method: action.method, headers: { 'Content-Type': 'application/json' },
        body: action.body ? JSON.stringify(action.body) : undefined,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Səbət yenilənmədi');
      return data;
    },
    onMutate: async action => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Cart>(key);
      if (previous && action.method !== 'POST') {
        const quantity = (action.body as { quantity?: number } | undefined)?.quantity;
        const items = action.method === 'DELETE'
          ? previous.items.filter(i => action.id && i.id !== action.id)
          : previous.items.map(i => i.id === action.id ? { ...i, quantity: quantity! } : i);
        queryClient.setQueryData<Cart>(key, { items, total: items.reduce((s, i) => s + Math.round(i.price * 100) * i.quantity, 0) / 100,
          itemCount: items.reduce((s, i) => s + i.quantity, 0) });
      }
      return { previous };
    },
    onError: (_error, _action, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => { queryClient.invalidateQueries({ queryKey: key }); },
  });
  return { cart, isLoading, error: mutation.error ?? error,
    addToCart: (body: LineSelection & { quantity: number }) => mutation.mutate({ method: 'POST', body }),
    updateQuantity: (selection: LineSelection & { quantity: number }) => {
      if (!Number.isInteger(selection.quantity) || selection.quantity < 1 || selection.quantity > 100) throw new Error('Miqdar düzgün deyil');
      mutation.mutate({ method: 'PATCH', id: lineId(selection), body: { quantity: selection.quantity } });
    },
    removeFromCart: (selection: string | LineSelection) => mutation.mutate({ method: 'DELETE', id: lineId(typeof selection === 'string' ? { productId: selection } : selection) }),
    clearCart: () => mutation.mutate({ method: 'DELETE' }),
    isAdding: mutation.isPending && mutation.variables?.method === 'POST',
    isUpdating: mutation.isPending && mutation.variables?.method === 'PATCH',
    isRemoving: mutation.isPending && mutation.variables?.method === 'DELETE' && Boolean(mutation.variables.id),
    isClearing: mutation.isPending && mutation.variables?.method === 'DELETE' && !mutation.variables.id,
  };
}
