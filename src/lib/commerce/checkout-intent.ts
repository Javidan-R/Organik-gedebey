import { calendarDay } from './pickup';

type Selection = { type: string; productId?: string; variantId?: string | null; basketId?: string | null;
  basketVariantId?: string | null; qty: number; customConfig?: { kind?: 'table'; templateId?: string; tableName?: string; basketSize: string; theme: string; gifts: string[]; deliverySpeed: string;
    products: Array<{ productId: string; variantId: string; quantity: number }> } };
type SnapshotLine = { productId?: string | null; variantId?: string | null; basketId?: string | null; basketVariantId?: string | null;
  basketName?: string | null; basketVariantName?: string | null; qty: number };
export type CheckoutIntent = { customerName: string; customerPhone: string; customerEmail?: string | null;
  customerNotes?: string | null; paymentMethod: string; deliveryMethod: string; deliveryDate?: string | null; deliveryTimeSlot?: string | null; pickupDate?: string | null;
  pickupTime?: string | null; pickupSlotId?: string | null; items: Selection[] };
type ExistingOrder = { userId: string | null; customerName: string; customerPhone: string; customerEmail?: string | null;
  customerNotes?: string | null; paymentMethod: string; deliveryAddressText?: string | null; deliveryDate?: Date | null; deliveryTimeSlot?: string | null; pickupDate?: Date | null;
  pickupTime?: string | null; pickupSlotId?: string | null; items: unknown[] };
const uuid = (value: string | null | undefined) => Boolean(value && /^[0-9a-f-]{36}$/i.test(value));
const dateTime = (value: string | Date | null | undefined): number | null => value && String(value).trim() ? new Date(value).getTime() : null;

/** Exact pool key for a snapshot line; `null` variant refs stay empty so wildcards can match them later. */
function lineKey(line: SnapshotLine): string | null {
  if (line.productId) return `p:${line.productId}:${line.variantId ?? ''}`;
  if (line.basketId) return `b:${line.basketId}:${line.basketVariantId ?? ''}`;
  if (line.basketName != null) return `c:${line.basketName}${line.basketVariantName ?? ''}`;
  return null;
}

/** True when the client sent a concrete variant id; 'default'/null resolves server-side to any variant. */
function hasConcreteVariant(line: SnapshotLine): boolean {
  if (line.productId) return uuid(line.variantId);
  if (line.basketId) return uuid(line.basketVariantId);
  return true;
}

function wildcardPrefix(line: SnapshotLine): string | null {
  if (line.productId && !uuid(line.variantId)) return `p:${line.productId}:`;
  if (line.basketId && !uuid(line.basketVariantId)) return `b:${line.basketId}:`;
  return null;
}

/**
 * Multiset comparison with wildcard support: a requested 'default'/missing variant
 * resolves to whichever variant the server picked, so it may match any stored variant
 * of the same product/basket. Concrete variant ids must match exactly.
 */
function linesMatch(expected: SnapshotLine[], existing: SnapshotLine[]): boolean {
  const pool = new Map<string, number>();
  for (const line of existing) {
    const key = lineKey(line);
    if (!key) return false;
    pool.set(key, (pool.get(key) ?? 0) + line.qty);
  }
  const take = (key: string, qty: number): boolean => {
    const available = pool.get(key) ?? 0;
    if (available < qty) return false;
    pool.set(key, available - qty);
    return true;
  };
  const takeWildcard = (prefix: string, qty: number): boolean => {
    let remaining = qty;
    for (const [key, available] of pool) {
      if (remaining <= 0) break;
      if (!key.startsWith(prefix) || available <= 0) continue;
      const used = Math.min(available, remaining);
      pool.set(key, available - used);
      remaining -= used;
    }
    return remaining === 0;
  };
  // Concrete references claim their exact keys first so wildcards cannot steal them.
  for (const line of expected.filter(hasConcreteVariant)) {
    const key = lineKey(line);
    if (!key || !take(key, line.qty)) return false;
  }
  for (const line of expected.filter(line => !hasConcreteVariant(line))) {
    const prefix = wildcardPrefix(line);
    if (!prefix || !takeWildcard(prefix, line.qty)) return false;
  }
  return [...pool.values()].every(qty => qty === 0);
}

function selections(items: Selection[]): SnapshotLine[] | null {
  const lines: SnapshotLine[] = [];
  for (const item of items) {
    if (item.type === 'product') {
      if (!uuid(item.productId)) return null;
      lines.push({ productId: item.productId, variantId: item.variantId ?? null, qty: item.qty });
    } else if (item.customConfig) {
      const config = item.customConfig;
      for (const component of config.products) {
        if (!uuid(component.productId) || !uuid(component.variantId)) return null;
        lines.push({ productId: component.productId, variantId: component.variantId, qty: component.quantity * item.qty });
      }
      lines.push({ basketName: config.kind === 'table' ? `Süfrə dəsti: ${config.tableName || 'Kənd süfrəsi'}` : `Fərdi səbət: ${config.basketSize} / ${config.theme}`,
        basketVariantName: config.kind === 'table' ? `Süfrə; ${config.templateId || 'selection'}` : `Qablaşdırma; ${[...config.gifts].sort().join(', ')}; ${config.deliverySpeed}`, qty: item.qty });
    } else {
      if (!uuid(item.basketId)) return null;
      lines.push({ basketId: item.basketId, basketVariantId: item.basketVariantId ?? null, qty: item.qty });
    }
  }
  return lines;
}
/** An idempotency key belongs to the complete purchase intent, never just its monetary total. */
export function matchesCheckoutIntent(order: ExistingOrder, intent: CheckoutIntent, userId: string | null, address: string): boolean {
  if (order.userId !== userId || order.customerName !== intent.customerName || order.customerPhone !== intent.customerPhone ||
    (order.customerEmail ?? '').toLowerCase() !== (intent.customerEmail ?? '').toLowerCase() ||
    (order.customerNotes ?? '').trim() !== (intent.customerNotes ?? '').trim() ||
    (order.paymentMethod ?? 'CASH_ON_DELIVERY') !== (intent.paymentMethod ?? 'CASH_ON_DELIVERY') ||
    order.deliveryAddressText !== address) return false;
  const pickup = intent.deliveryMethod === 'pickup';
  if (dateTime(order.deliveryDate) !== dateTime(intent.deliveryDate) ||
    (order.deliveryTimeSlot ?? '').trim() !== (intent.deliveryTimeSlot ?? '').trim()) return false;
  if (Boolean(order.pickupSlotId) !== pickup) return false;
  if (pickup && (!order.pickupDate || calendarDay(order.pickupDate) !== intent.pickupDate?.slice(0, 10) ||
    (intent.pickupSlotId && order.pickupSlotId !== intent.pickupSlotId) ||
    (intent.pickupTime && order.pickupTime?.slice(0, 5) !== intent.pickupTime.slice(0, 5)))) return false;
  const expected = selections(intent.items);
  const existing: SnapshotLine[] = [];
  for (const value of order.items) {
    if (!value || typeof value !== 'object' || !('qty' in value) || !Number.isSafeInteger(value.qty)) return false;
    existing.push(value as SnapshotLine);
  }
  return expected !== null && linesMatch(expected, existing);
}
