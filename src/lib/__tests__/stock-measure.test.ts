import { packMeasure, packsFromMeasuredQuantity, saleUnitSnapshot, stockQuantityLabel } from '@/lib/commerce/stock-measure';

test('five kilograms of a 500 gram variant creates ten sale packs', () => {
  const pack = { name: 'Limon 500 qram', unit: 'paket' };
  const measure = packMeasure(pack)!;
  expect(measure).toEqual({ amountMilli: 500, unit: 'kq' });
  expect(packsFromMeasuredQuantity('5', measure)).toBe(10);
  expect(packsFromMeasuredQuantity('5,2', measure)).toBeNull();
  expect(stockQuantityLabel(10, pack)).toBe('10 paket · 5 kq');
  expect(saleUnitSnapshot(pack)).toBe('paket (0.5 kq)');
});

test('stock keeps actual unit and never treats a piece as a kilogram', () => {
  expect(stockQuantityLabel(50, { name: 'Limon', unit: 'ədəd' })).toBe('50 ədəd');
  expect(packMeasure({ name: 'Süd 500 ml', unit: 'butulka' })).toEqual({ amountMilli: 500, unit: 'litr' });
  expect(packMeasure({ name: 'Süd', unit: 'paket', weight: '0.25' })).toEqual({ amountMilli: 250, unit: 'kq' });
});
