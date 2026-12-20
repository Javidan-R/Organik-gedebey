import { accountContract, financeAccountPatch } from '@/lib/commerce/finance-contracts';
import { formatVitalValue, webVitalInput } from '@/lib/performance/vitals';
import { parseErrorLogId } from '@/lib/services/errorLogs';
import { swapAdjacentAboutUsItems } from '@/lib/services/about-us-order';

test('validates telemetry and retains the path without identities, query or fragment', () => {
  const result = webVitalInput.parse({
    name: 'CLS', rating: 'good', value: 0.019,
    url: 'https://yaylaq.example/products?customer=123#info',
    userId: 'untrusted',
  });
  expect(result).toEqual({ name: 'CLS', rating: 'good', value: 0.019, url: '/products' });
  expect(webVitalInput.safeParse({ ...result, url: 'javascript:alert(1)' }).success).toBe(false);
  expect(webVitalInput.safeParse({ ...result, value: 10_000_000 }).success).toBe(false);
  expect(formatVitalValue('CLS', 0.019)).toBe('0.019');
  expect(formatVitalValue('LCP', 244.1)).toBe('244 ms');
});

test('rejects malformed error identifiers before querying PostgreSQL', () => {
  expect(parseErrorLogId('5')).toBe(5);
  for (const invalid of ['5.0', '01', '-3', '2147483648', '42x', '1e2']) {
    expect(parseErrorLogId(invalid)).toBeNull();
  }
});

test('moves one adjacent item and rejects stale swaps', () => {
  const original = ['first', 'second', 'third'];
  expect(swapAdjacentAboutUsItems(original, 'second', 'third')).toEqual(['first', 'third', 'second']);
  expect(swapAdjacentAboutUsItems(original, 'first', 'third')).toBeNull();
  expect(swapAdjacentAboutUsItems(original, 'missing', 'third')).toBeNull();
  expect(original).toEqual(['first', 'second', 'third']);
});

test('editing only a finance account name preserves its currency', () => {
  expect(financeAccountPatch.parse({ name: 'Əmanət hesabı' })).toEqual({ name: 'Əmanət hesabı' });
  expect(accountContract.parse({ id: 'a', name: 'Əmanət', type: 'bank', balance: '1.10', currency: 'USD' }))
    .toMatchObject({ balance: 1.1, currency: 'USD' });
  expect(financeAccountPatch.safeParse({ currency: 'usd' }).success).toBe(false);
});

test('catalogue stock history records only real movement with an actor and both balances', async () => {
  const { catalogStockChange } = await import('@/lib/services/catalogStockJournal');
  expect(catalogStockChange('p', 7, { id: 'v', stock: 7, unit: 'ədəd' }, 'admin')).toBeNull();
  expect(catalogStockChange('p', 7, { id: 'v', stock: 4, unit: 'ədəd' }, 'admin')).toMatchObject({
    productId: 'p',
    variantId: 'v',
    type: 'ADJUSTMENT',
    qtyChange: -3,
    qtyBefore: 7,
    qtyAfter: 4,
    createdBy: 'admin',
  });
  expect(() => catalogStockChange('p', 7, { id: 'v', stock: 2_147_483_648, unit: null }, 'admin')).toThrow();
});

test('legacy header banners display the current checkout offers without changing custom copy', async () => {
  const { freeDeliveryPromotion, introductoryPromotion, refreshLegacyPromotion } = await import('@/lib/storefront/promotions');
  expect(refreshLegacyPromotion('🚀 50 AZN-dən yuxarı sifarişə PULSUZ çatdırılma!')).toBe(freeDeliveryPromotion);
  expect(refreshLegacyPromotion('🎁 İlk sifarişə 10% endirim! ')).toBe(introductoryPromotion);
  expect(refreshLegacyPromotion('🎁 İlk 3 sifarişə 10% endirim!')).toBe(introductoryPromotion);
  expect(refreshLegacyPromotion('Payız sovqatları kataloqda')).toBe('Payız sovqatları kataloqda');
});
