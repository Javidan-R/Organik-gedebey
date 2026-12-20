import { moneyCents, lineTotal } from './rules';
import { CommerceError } from './errors';

export function posPayment(totalCents: number, method: 'cash' | 'card' | 'mixed', cash: number, card: number) {
  const cashCents = method === 'card' ? 0 : moneyCents(cash);
  const cardCents = method === 'cash' ? 0 : moneyCents(card);
  if (cardCents > totalCents || cashCents + cardCents < totalCents) throw new CommerceError('Ödəniş məbləği düzgün deyil');
  const changeCents = cashCents + cardCents - totalCents;
  return { cashCents: cashCents - changeCents, cardCents, tenderedCents: cashCents + cardCents, changeCents };
}

export function posQuantities(items: { productId: string; variantId: string; qty: number }[]) {
  const quantities = new Map<string, { productId: string; qty: number }>();
  for (const item of items) {
    lineTotal(0, item.qty);
    const previous = quantities.get(item.variantId);
    if (previous && previous.productId !== item.productId) throw new CommerceError('Məhsul və variant uyğun deyil');
    const qty = (previous?.qty ?? 0) + item.qty;
    lineTotal(0, qty);
    quantities.set(item.variantId, { productId: item.productId, qty });
  }
  return quantities;
}
