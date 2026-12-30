export type CashLine = {
  productId: string | null;
  productName: string;
  quantity: string;
  unit: string | null;
  revenue: string;
  knownCost: string;
  unknownCostQuantity: string;
  physical: { quantity: number; unit: string } | null;
};

export function moneyMinor(value: string): bigint {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw new Error('Invalid decimal amount');
  const amount = BigInt(match[2]) * 100n + BigInt((match[3] ?? '').padEnd(2, '0'));
  return match[1] ? -amount : amount;
}

export function minorDecimal(value: bigint): string {
  const absolute = value < 0n ? -value : value;
  return `${value < 0n ? '-' : ''}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
}

export function groupCashLines<T extends CashLine>(lines: T[]) {
  const groups = new Map<string, { name: string; lines: T[]; revenue: bigint; cost: bigint; unknown: number; units: Map<string, number> }>();
  for (const line of lines) {
    const key = line.productId ?? `historical:${line.productName}`;
    const group = groups.get(key) ?? { name: line.productName, lines: [], revenue: 0n, cost: 0n, unknown: 0, units: new Map<string, number>() };
    group.lines.push(line);
    group.revenue += moneyMinor(line.revenue);
    group.cost += moneyMinor(line.knownCost);
    group.unknown += Number(line.unknownCostQuantity);
    const unit = line.physical?.unit || line.unit || 'ədəd';
    const milli = Math.round((line.physical?.quantity ?? Number(line.quantity)) * 1000);
    group.units.set(unit, (group.units.get(unit) ?? 0) + milli);
    groups.set(key, group);
  }
  return Array.from(groups, ([key, group]) => ({ key, ...group, quantities: Array.from(group.units, ([unit, milli]) => ({ unit, quantity: milli / 1000 })) }));
}
