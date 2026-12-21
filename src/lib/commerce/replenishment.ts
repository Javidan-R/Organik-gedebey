/** Weighted stock valuation in integer qəpik. Existing unknown cost stays unknown. */
export function replenishedUnitCost(stock: number, existing: string | null, received: number, incoming: string): string | null {
  if (stock > 0 && existing === null) return null;
  const toCents = (value: string) => BigInt(Math.round(Number(value) * 100));
  const units = BigInt(stock + received);
  const value = BigInt(stock) * toCents(existing ?? '0') + BigInt(received) * toCents(incoming);
  const cents = (value + units / 2n) / units;
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}

export function receiptDetails(refType: string | null, notes: string | null) {
  if (refType !== 'MANUAL_RECEIPT_PRICE' || !notes) return null;
  try {
    return JSON.parse(notes) as { note: string; previousPrice: string; salePrice: string };
  } catch {
    return null;
  }
}

