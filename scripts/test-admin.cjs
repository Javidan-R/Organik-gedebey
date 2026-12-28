// Run: node --test scripts/test-admin.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file) {
  const loadedModule = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInNewContext(`(function(module,exports){${code}})`, { URLSearchParams, Date, Map, Promise, Number, Error })(loadedModule, loadedModule.exports);
  return loadedModule.exports;
}
const { buildOrderSearch, parseOrderListFilters, settleInBatches, orderDateBoundary } = load('src/lib/commerce/admin-orders.ts');

test('Baku week/month filters include local midnight with an exclusive next-day end', () => {
  const filters = { search: '  alma  ', status: 'all', paymentStatus: 'all', dateRange: 'week', page: 2 };
  // Sunday UTC is already Monday in Baku; week must start on the Baku Monday.
  let params = buildOrderSearch(filters, new Date('2026-11-08T21:00:00Z'));
  assert.equal(params.get('dateFrom'), '2026-11-09T00:00:00+04:00');
  assert.equal(params.get('dateTo'), '2026-11-10T00:00:00+04:00');
  assert.equal(params.get('search'), 'alma');
  params = buildOrderSearch({ ...filters, dateRange: 'month' }, new Date('2026-10-31T21:00:00Z'));
  assert.equal(params.get('dateFrom'), '2026-11-01T00:00:00+04:00');
  assert.equal(buildOrderSearch({ ...filters, dateRange: 'all' }).has('dateFrom'), false);
});

test('bulk writes are bounded and retain failure positions for retry selection', async () => {
  let active = 0, peak = 0;
  const results = await settleInBatches([0, 1, 2, 3, 4, 5, 6], async id => {
    active++; peak = Math.max(peak, active);
    await Promise.resolve(); active--;
    if (id === 2 || id === 5) throw new Error('conflict');
    return id;
  }, 3);
  assert.equal(peak, 3);
  assert.deepEqual(Array.from(results, (result, index) => result.status === 'rejected' ? index : -1).filter(index => index >= 0), [2, 5]);
  await assert.rejects(settleInBatches([], async () => {}, 0));
});

test('commerce invalidation refreshes the actual dashboard and admin inventory keys', async () => {
  const { invalidateCommerce } = load('src/lib/commerce/query-invalidation.ts');
  const keys = [];
  await invalidateCommerce({ invalidateQueries: async ({ queryKey }) => keys.push(queryKey.join('/')) });
  for (const key of ['admin/products', 'catalog', 'baskets', 'admin-inventory', 'daily-summary', 'dashboard-summary', 'dashboard-breakdown', 'dashboard-forecast']) assert.ok(keys.includes(key), key);
  assert.equal(new Set(keys).size, keys.length);
});


test('order API boundaries preserve explicit timestamps and reject impossible calendar dates', () => {
  assert.equal(orderDateBoundary('2026-11-09').toISOString(), '2026-11-08T20:00:00.000Z');
  assert.equal(orderDateBoundary('2026-11-09', true).toISOString(), '2026-11-09T20:00:00.000Z');
  assert.equal(orderDateBoundary('2026-11-10T00:00:00+04:00', true).toISOString(), '2026-11-09T20:00:00.000Z');
  assert.throws(() => orderDateBoundary('2026-02-31'));
  assert.throws(() => orderDateBoundary('2026-11-09T12:00:00'));
});

test('dashboard links preserve status, date range, payment and work queue through order filters', () => {
  const filters = parseOrderListFilters(new URLSearchParams('status=DELIVERED&paymentStatus=UNPAID&from=2026-12-01&to=2026-12-27&attention=unpaid&search=ORG-123'));
  assert.equal(filters.dateRange, 'custom');
  const api = buildOrderSearch({ ...filters, page: 2 });
  assert.equal(api.get('dateFrom'), '2026-12-01');
  assert.equal(api.get('dateTo'), '2026-12-27');
  assert.equal(api.get('status'), 'DELIVERED');
  assert.equal(api.get('paymentStatus'), 'UNPAID');
  assert.equal(api.get('attention'), 'unpaid');
  assert.equal(api.get('search'), 'ORG-123');
});
