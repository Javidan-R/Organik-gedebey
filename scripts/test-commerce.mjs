// Dependency-free regression checks against the actual TypeScript implementation.
// Run: node --test scripts/test-commerce.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
import path from 'node:path';
const cache = new Map();
function load(file) {
  const absolute = path.resolve(file);
  if (cache.has(absolute)) return cache.get(absolute);
  const exports = [];
  let source = stripTypeScriptTypes(readFileSync(absolute, 'utf8'));
  source = source.replace(/import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"];?/g,
    (_, names, spec) => `const {${names}} = require(${JSON.stringify(spec)});`);
  source = source.replace(/export\s+(const|function|class)\s+(\w+)/g, (_, kind, name) => {
    exports.push(name); return `${kind} ${name}`;
  });
  const loadedModule = { exports: {} };
  const requireLocal = spec => load(path.resolve(path.dirname(absolute), `${spec}.ts`));
  vm.runInThisContext(`(function(require, module) {${source}\nmodule.exports = {${exports.join(',')}};\n})`, { filename: absolute })(requireLocal, loadedModule);
  cache.set(absolute, loadedModule.exports);
  return loadedModule.exports;
}
const rules = load('src/lib/commerce/rules.ts');
const calc = load('src/lib/calc.ts');
const at = new Date('2026-11-06T12:00:00Z');
const discounted = fields => ({ price: 10, discountType: 'PERCENTAGE', discountValue: 20, ...fields });
test('discount windows apply independently and invalid/negative discounts are inactive', () => {
  for (const fields of [{ discountStart: '2027-01-01' }, { discountEnd: '2020-01-01' }, { discountEnd: 'invalid' }, { discountValue: -5 }]) {
    assert.equal(calc.isDiscountActive(discounted(fields), at), false);
    assert.equal(calc.productDisplayPrice(discounted(fields), at), 10);
  }
  assert.equal(calc.isDiscountActive(discounted({ discountStart: '2020-01-01' }), at), true);
  assert.equal(calc.productDisplayPrice(discounted({}), at), 8);
});
test('money calculations round in cents and cannot produce negative prices', () => {
  assert.equal(calc.finalPrice(10, 'percentage', 150), 0);
  assert.equal(calc.finalPrice(10, 'fixed', 20), 0);
  assert.equal(calc.finalPrice(10, 'fixed', -5), 10);
  assert.equal(rules.lineTotal(0.1, 3) + rules.lineTotal(0.2, 3), 90);
  for (const qty of [0, -1, 1.5, NaN, Infinity, 101]) assert.throws(() => rules.lineTotal(1, qty));
});
test('delivery boundaries match frontend and checkout', () => {
  for (const [subtotal, fee] of [[0, 0], [0.01, 3], [50, 3], [50.01, 0], [100, 0]]) {
    assert.equal(calc.calculateDeliveryFee(subtotal), fee);
    assert.equal(rules.deliveryFee(subtotal), fee);
  }
});
test('duplicate variant lines share the same stock limit', () => {
  assert.throws(() => rules.assertStock([{ key: 'v', quantity: 2, stock: 3 }, { key: 'v', quantity: 2, stock: 3 }]));
  assert.doesNotThrow(() => rules.assertStock([{ key: 'v', quantity: 1, stock: 3 }, { key: 'v', quantity: 2, stock: 3 }]));
  assert.throws(() => rules.assertStock([{ key: 'v', quantity: 1, stock: NaN }]));
});
test('custom packaging, gifts and speed have authoritative prices', () => {
  assert.equal(rules.customExtrasPrice('medium', ['ribbon', 'tea-set'], 'express'), 29);
  assert.equal(rules.customExtrasPrice('small', ['card'], 'standard'), 5);
  for (const args of [['huge', [], 'standard'], ['small', ['unknown'], 'standard'], ['small', ['ribbon', 'ribbon'], 'standard'], ['small', [], 'unknown']]) {
    assert.throws(() => rules.customExtrasPrice(...args));
  }
});
test('terminal order and pickup states cannot be replayed', () => {
  assert.deepEqual(rules.ORDER_TRANSITIONS.CANCELLED, []);
  assert.deepEqual(rules.ORDER_TRANSITIONS.REFUNDED, []);
  assert.equal(rules.ORDER_TRANSITIONS.PENDING.includes('DELIVERED'), false);
  assert.deepEqual(rules.PICKUP_TRANSITIONS.COLLECTED, []);
  assert.equal(rules.PICKUP_TRANSITIONS.READY.includes('COLLECTED'), true);
});
const pickup = load('src/lib/commerce/pickup.ts');
const validation = load('src/lib/commerce/product-validation.ts');
test('pickup calendar boundaries and selected slot date use Baku time', () => {
  assert.equal(pickup.pickupDayRange('2026-11-07').start.toISOString(), '2026-11-06T20:00:00.000Z');
  assert.throws(() => pickup.pickupDayRange('2026-02-30'));
  const slot = { date: new Date('2026-11-07T00:00:00Z'), startTime: '09:00:00', endTime: '11:00:00', booked: 0, capacity: 2, status: 'AVAILABLE' };
  assert.equal(pickup.pickupTimeForSlot(slot, '2026-11-07', '09:00', at), '09:00');
  assert.throws(() => pickup.pickupTimeForSlot(slot, '2026-11-08', '09:00', at));
  assert.throws(() => pickup.pickupTimeForSlot(slot, '2026-11-07', '11:00', at));
  assert.throws(() => pickup.pickupTimeForSlot({ ...slot, booked: 2 }, '2026-11-07', '09:00', at));
  assert.throws(() => pickup.pickupTimeForSlot(slot, '2026-11-07', '09:00', new Date('2026-11-08')));
});
test('admin edits reject invalid prices and variants while allowing zero thresholds', () => {
  for (const data of [{ price: -1 }, { variants: [null] }, { variants: [{ stock: 1.5 }] }, { variants: [{ isDefault: true }, { isDefault: true }] }, { discountType: 'percentage', discountValue: 101 }, { archived: 'false' }]) {
    assert.ok(validation.productUpdateError(data));
  }
  assert.equal(validation.productUpdateError({ minStock: 0, variants: [{ name: 'Standart', stock: 0, price: 0 }] }), null);
});

const reporting = load('src/lib/commerce/reporting.ts');
test('business reports reject impossible dates and use an exclusive Baku day boundary', () => {
  for (const date of ['2026-02-29', '2026-02-31', '2026-13-01', 'invalid']) assert.equal(reporting.isBusinessDate(date), false);
  assert.equal(reporting.isBusinessDate('2024-02-29'), true);
  const range = reporting.businessDayRange('2026-11-06');
  assert.equal(range.start.toISOString(), '2026-11-05T20:00:00.000Z');
  assert.equal(range.end.toISOString(), '2026-11-06T20:00:00.000Z');
  assert.equal(reporting.businessHour('2026-11-05T20:30:00Z'), 0);
  assert.equal(reporting.businessHour('2026-11-06T19:59:59Z'), 23);
  for (const status of ['PENDING', 'CANCELLED', 'REFUNDED']) assert.equal(reporting.SALES_STATUSES.includes(status), false);
});

const { customBasketQuote } = load('src/lib/commerce/custom-quote.ts');
test('table selections form one quote without packaging charges and use component stock', () => {
  const catalog = [
    { id: 'honey', variants: [{ id: 'jar', price: 12.15, stock: 10 }] },
    { id: 'cheese', variants: [{ id: 'pack', price: 6.20, stock: 7 }] },
  ];
  const config = { kind: 'table', basketSize: 'family', gifts: [], deliverySpeed: 'standard',
    products: [{ productId: 'honey', variantId: 'jar', quantity: 2 }, { productId: 'cheese', variantId: 'pack', quantity: 1 }] };
  assert.deepEqual(customBasketQuote(config, catalog), { price: 30.5, stock: 5 });
  assert.deepEqual(customBasketQuote({ ...config, kind: undefined }, catalog), { price: 48.5, stock: 5 });
  assert.equal(customBasketQuote({ ...config, gifts: ['ribbon'] }, catalog), null);
  assert.equal(customBasketQuote({ ...config, deliverySpeed: 'express' }, catalog), null);
  assert.equal(customBasketQuote({ ...config, products: [] }, catalog), null);
  assert.equal(customBasketQuote(config, [{ ...catalog[0], archived: true }, catalog[1]]), null);
  assert.equal(customBasketQuote(config, [catalog[0]]), null);
});
test('table quantities respect checkout limits, duplicate components and current prices', () => {
  const config = { kind: 'table', basketSize: 'family', products: [{ productId: 'p', variantId: 'v', quantity: 4 }] };
  assert.deepEqual(customBasketQuote(config, [{ id: 'p', variants: [{ id: 'v', price: 0.1, stock: 1000 }] }]), { price: 0.4, stock: 25 });
  const catalog = [{ id: 'p', variants: [{ id: 'v', price: 2, stock: 10 }] }];
  assert.deepEqual(customBasketQuote({ ...config, products: [...config.products, ...config.products] }, catalog), { price: 16, stock: 1 });
  assert.equal(customBasketQuote({ ...config, products: [{ ...config.products[0], quantity: -1 }] }, catalog), null);
  assert.deepEqual(customBasketQuote(config, [{ id: 'p', variants: [{ id: 'v', price: 3, stock: 0 }] }]), { price: 12, stock: 0 });
  for (const invalid of [-1, NaN, Infinity, '', 'invalid']) {
    assert.equal(customBasketQuote(config, [{ id: 'p', variants: [{ id: 'v', basePrice: invalid, stock: 3 }] }]), null);
  }
  assert.deepEqual(customBasketQuote(config, [{ id: 'p', variants: [{ id: 'v', price: 0, stock: 3 }] }]), { price: 0, stock: 0 });
});
