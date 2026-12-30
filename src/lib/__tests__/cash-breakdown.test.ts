import { groupCashLines, moneyMinor, minorDecimal } from '../commerce/cash-breakdown';
import { replenishedUnitCost } from '../commerce/replenishment';

describe('cash breakdown', () => {
  it('adds decimal amounts without floating point rounding', () => {
    expect(minorDecimal(moneyMinor('0.10') + moneyMinor('0.20'))).toBe('0.30');
    expect(minorDecimal(moneyMinor('-123.01'))).toBe('-123.01');
  });
  it('groups product variants while preserving physical units and historical cost', () => {
    const base = { productId: 'p1', productName: 'Pendir', quantity: '10', unit: 'paket', revenue: '50.00', knownCost: '30.00', unknownCostQuantity: '0' };
    const [group] = groupCashLines([
      { ...base, physical: { quantity: 5, unit: 'kq' } },
      { ...base, revenue: '75.00', physical: { quantity: 10, unit: 'kq' } },
      { ...base, quantity: '2', unit: 'ədəd', physical: null },
    ]);
    expect(group.revenue).toBe(17500n);
    expect(group.quantities).toEqual([{ unit: 'kq', quantity: 15 }, { unit: 'ədəd', quantity: 2 }]);
  });
  it('uses weighted historical valuation and preserves missing cost', () => {
    expect(replenishedUnitCost(10, '2.00', 10, '3.00')).toBe('2.50');
    expect(replenishedUnitCost(10, null, 10, '3.00')).toBeNull();
  });
});
