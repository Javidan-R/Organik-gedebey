import { productDisplayPrice } from '@/lib/calc';
import { bakuToday } from '@/lib/operations/contracts';
import type { Product } from '@/lib/types';

type OrderItem = { productId: string; qty: number | string; priceAtOrder: number | string };
type ReportOrder = { createdAt?: string | Date | null; status?: string; total?: string | number | null; items: OrderItem[] };

const isCompleted = (order: ReportOrder) => order.status?.toUpperCase() === 'DELIVERED';
const cents = (value: unknown) => {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? Math.round(number * 100) : 0;
};
const lineCents = (item: OrderItem) => {
  const quantity = Number(item.qty);
  return Number.isFinite(quantity) && quantity > 0 ? Math.round(cents(item.priceAtOrder) * quantity) : 0;
};

export function buildTimeSeries(orders: readonly ReportOrder[]) {
  const totals = new Map<string, { cents: number; count: number }>();
  for (const order of orders) {
    if (!isCompleted(order) || !order.createdAt) continue;
    const timestamp = new Date(order.createdAt);
    if (Number.isNaN(timestamp.getTime())) continue;
    const day = bakuToday(timestamp);
    const row = totals.get(day) ?? { cents: 0, count: 0 };
    row.cents += order.total == null ? order.items.reduce((sum, item) => sum + lineCents(item), 0) : cents(order.total);
    row.count++;
    totals.set(day, row);
  }
  return [...totals].sort(([left], [right]) => left.localeCompare(right))
    .map(([date, row]) => ({ date, revenue: row.cents / 100, count: row.count }));
}

export function buildTopProducts(orders: readonly ReportOrder[], products: readonly Pick<Product, 'id' | 'name'>[], top = 10) {
  const names = new Map(products.map(product => [product.id, product.name]));
  const totals = new Map<string, number>();
  for (const order of orders) {
    if (!isCompleted(order)) continue;
    for (const item of order.items) totals.set(item.productId, (totals.get(item.productId) ?? 0) + lineCents(item));
  }
  return [...totals].sort(([leftId, left], [rightId, right]) => right - left || leftId.localeCompare(rightId))
    .slice(0, Math.max(0, top)).map(([id, value]) => ({ name: names.get(id) ?? '—', value: value / 100 }));
}

export function buildPriceBands(products: readonly Product[]) {
  const bands = [0, 5, 10, 15, 25, 50, 100];
  const counts = bands.map(() => 0);
  for (const product of products) {
    const price = productDisplayPrice(product);
    if (!Number.isFinite(price) || price < 0) continue;
    const upper = bands.findIndex(boundary => boundary > price);
    counts[upper < 0 ? bands.length - 1 : upper - 1]++;
  }
  return bands.flatMap((lower, index) => counts[index]
    ? [{ name: index + 1 < bands.length ? `${lower}-${bands[index + 1]}` : `>${lower}`, value: counts[index] }]
    : []);
}
