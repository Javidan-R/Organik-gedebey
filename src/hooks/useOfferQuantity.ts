'use client';

import { useCallback, useState, type SetStateAction } from 'react';

export function useOfferQuantity(
  itemId: string | undefined,
  variantId: string | undefined,
  maximum: number,
) {
  const limit = Math.max(1, maximum);
  const [selection, setSelection] = useState({ itemId, variantId, quantity: 1 });
  const sameOffer = selection.itemId === itemId && selection.variantId === variantId;
  const quantity = sameOffer ? Math.min(selection.quantity, limit) : 1;

  if (!sameOffer || selection.quantity !== quantity) {
    setSelection({ itemId, variantId, quantity });
  }

  const setQuantity = useCallback((action: SetStateAction<number>) => {
    setSelection(previous => {
      const current = previous.itemId === itemId && previous.variantId === variantId
        ? Math.min(previous.quantity, limit)
        : 1;
      const next = typeof action === 'function' ? action(current) : action;
      return { itemId, variantId, quantity: Math.max(1, Math.min(next, limit)) };
    });
  }, [itemId, variantId, limit]);

  return [quantity, setQuantity] as const;
}
