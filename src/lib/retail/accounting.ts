import type { Kind } from './contracts';

export class LedgerError extends Error {}

export interface Movement {
  kind: Kind;
  quantity: bigint;
  price: bigint;
  discount: bigint;
}

function divideRounded(value: bigint, divisor: bigint) {
  return (value + divisor / 2n) / divisor;
}

export function applyMovement(movement: Movement, stock = { quantity: 0n, value: 0n }) {
  const { kind, quantity, price, discount } = movement;
  const amount = kind === 'damage' ? 0n : kind === 'expense' ? price : divideRounded(quantity * price, 1000n) - discount;
  if (amount < 0n) throw new LedgerError('Endirim satış məbləğindən çox ola bilməz.');
  if (kind === 'expense') return { amount, cost: 0n, ...stock };
  if (kind === 'stock') return { amount, cost: 0n, quantity, value: amount };
  if (kind === 'receipt') return { amount, cost: 0n, quantity: stock.quantity + quantity, value: stock.value + amount };
  if (quantity > stock.quantity) throw new LedgerError('Seçilmiş tarixdə kifayət qədər stok yoxdur.');
  const cost = quantity === 0n ? 0n : divideRounded(stock.value * quantity, stock.quantity);
  return { amount, cost, quantity: stock.quantity - quantity, value: stock.value - cost };
}

export function safeInteger(value: bigint | string) {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) throw new LedgerError('Hesabatın məbləği dəstəklənən həddi aşır.');
  return result;
}

type Totals = { revenue: number; cogs: number; damage: number; expenses: number; stockValue: number };
export function ratio(value: number, base: number) {
  if (!base) return null;
  const numerator = BigInt(Math.abs(value)) * 1000n;
  return Number(divideRounded(numerator, BigInt(base))) * Math.sign(value) / 10;
}

export function budgetAllocation(net: number, percent: number) {
  const available = Math.max(0, net);
  const budget = Number(divideRounded(BigInt(available) * BigInt(percent), 100n));
  return { budget, reserve: available - budget };
}

export function summarize(totals: Totals) {
  const { revenue, cogs, damage, expenses } = totals;
  const gross = revenue - cogs;
  const net = safeInteger(BigInt(gross) - BigInt(damage) - BigInt(expenses));
  return { ...totals, gross, net, margin: ratio(gross, revenue), expenseRatio: ratio(expenses, revenue), profitRatio: ratio(net, revenue) };
}
