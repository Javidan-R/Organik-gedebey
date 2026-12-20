/** Business reporting uses Baku calendar days, independent of the server timezone. */
export const SALES_STATUSES = ['CONFIRMED', 'PREPARING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;
export function isBusinessDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function businessDayRange(value: string) {
  if (!isBusinessDate(value)) throw new Error('Tarix düzgün deyil (YYYY-MM-DD)');
  const start = new Date(`${value}T00:00:00+04:00`);
  return { start, end: new Date(start.getTime() + 86_400_000) };
}
export function businessHour(value: Date | string): number {
  return new Date(new Date(value).getTime() + 4 * 3_600_000).getUTCHours();
}
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function dailyEconomics(values: {
  sales: number; costOfGoods: number; expenses: number; spoilage: number; ledgerIn: number; ledgerOut: number;
}) {
  const grossProfit = roundMoney(values.sales - values.costOfGoods);
  const netProfit = roundMoney(grossProfit - values.expenses - values.spoilage);
  return {
    grossProfit, netProfit,
    grossMargin: values.sales > 0 ? roundMoney(100 * grossProfit / values.sales) : null,
    netMargin: values.sales > 0 ? roundMoney(100 * netProfit / values.sales) : null,
    cashFlow: roundMoney(values.ledgerIn - values.ledgerOut),
  };
}
