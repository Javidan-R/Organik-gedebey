import { finalPrice, calculateDeliveryFee, ageInDays, productDisplayPrice } from '../calc';
import type { Product } from '@/types/products';

describe('Commerce calculations', () => {
  it('calculates percentage and fixed discounts in cents', () => {
    expect(finalPrice(100, 'PERCENTAGE', 20)).toBe(80);
    expect(finalPrice(100, 'FIXED', 15)).toBe(85);
    expect(finalPrice(10, 'PERCENTAGE', 150)).toBe(0);
  });
  it('does not apply an expired product discount', () => {
    const product = { price: 10, discountType: 'PERCENTAGE', discountValue: 20, discountEnd: '2020-01-01' } as Product;
    expect(productDisplayPrice(product, new Date('2026-11-06'))).toBe(10);
  });
  it('uses the same delivery threshold as checkout', () => {
    expect(calculateDeliveryFee(50)).toBe(3);
    expect(calculateDeliveryFee(50.01)).toBe(0);
    expect(calculateDeliveryFee(0)).toBe(0);
  });
  it('handles missing and future batch dates', () => {
    expect(ageInDays(null as any)).toBe(0);
    expect(ageInDays('2027-01-01', '2026-11-06')).toBe(0);
    expect(ageInDays('2026-11-05', '2026-11-06')).toBe(1);
  });
});
