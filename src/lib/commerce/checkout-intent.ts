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
function signature(lines: SnapshotLine[]): string {
  const amounts = new Map<string, number>();
  for (const line of lines) {
    const key = JSON.stringify(line.productId ? ['p', line.productId, line.variantId]
      : line.basketId ? ['b', line.basketId, line.basketVariantId]
      : ['custom', line.basketName, line.basketVariantName]);
    amounts.set(key, (amounts.get(key) ?? 0) + line.qty);
  }
  return JSON.stringify([...amounts].sort(([a], [b]) => a.localeCompare(b)));
}
function selections(items: Selection[]): SnapshotLine[] | null {
  const lines: SnapshotLine[] = [];
  for (const item of items) {
    if (item.type === 'product') {
      if (!uuid(item.variantId)) return null;
      lines.push({ productId: item.productId, variantId: item.variantId, qty: item.qty });
    } else if (item.customConfig) {
      const config = item.customConfig;
      for (const component of config.products) lines.push({ productId: component.productId, variantId: component.variantId, qty: component.quantity * item.qty });
      lines.push({ basketName: config.kind === 'table' ? `Süfrə dəsti: ${config.tableName || 'Kənd süfrəsi'}` : `Fərdi səbət: ${config.basketSize} / ${config.theme}`,
        basketVariantName: config.kind === 'table' ? `Süfrə; ${config.templateId || 'selection'}` : `Qablaşdırma; ${[...config.gifts].sort().join(', ')}; ${config.deliverySpeed}`, qty: item.qty });
    } else {
      if (!uuid(item.basketId) || !uuid(item.basketVariantId)) return null;
      lines.push({ basketId: item.basketId, basketVariantId: item.basketVariantId, qty: item.qty });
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
  return expected !== null && signature(expected) === signature(existing);
}
