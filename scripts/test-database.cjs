// Regression tests run without a database connection or production secrets.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function loadModule(spec, mocks = {}, globals = {}, cache = new Map()) {
  if (Object.hasOwn(mocks, spec)) return mocks[spec];
  if (!spec.startsWith('@/') && !path.isAbsolute(spec)) return require(spec);
  let file = spec.startsWith('@/') ? path.resolve('src', spec.slice(2)) : spec;
  if (!file.endsWith('.ts')) file += '.ts';
  if (cache.has(file)) return cache.get(file).exports;
  const loadedModule = { exports: {} }; cache.set(file, loadedModule);
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const local = name => loadModule(name.startsWith('.') ? path.resolve(path.dirname(file), name) : name, mocks, globals, cache);
  vm.runInNewContext(`(function(require,module,exports){${source}\n})`, { process, console, URL, Date, performance, Map, Set, ...globals }, { filename: file })(local, loadedModule, loadedModule.exports);
  return loadedModule.exports;
}
const load = (spec, mocks, globals) => loadModule(spec, mocks, globals);

test('database options keep timeouts in seconds, verify TLS remotely and support pooled connections', () => {
  const { databaseOptions } = load('@/lib/db/options');
  const remote = databaseOptions('postgres://user:password@db.example.com/app?channel_binding=require&sslmode=require', 'production');
  assert.equal(remote.options.ssl, 'verify-full');
  assert.equal(remote.options.connect_timeout, 10);
  assert.equal(remote.options.max_lifetime, 1200);
  assert.equal(remote.options.max, 10);
  assert.equal(remote.options.prepare, false);
  assert.equal(new URL(remote.url).searchParams.has('channel_binding'), false);
  assert.equal(databaseOptions('postgres://user@localhost/app', 'test').options.ssl, false);
  assert.throws(() => databaseOptions('https://example.com/app'));
});
test('POS merges repeated variant quantities before checking stock and rejects mismatched ownership', () => {
  const { posQuantities } = load('@/lib/commerce/pos');
  assert.equal(posQuantities([{ productId: 'p', variantId: 'v', qty: 2 }, { productId: 'p', variantId: 'v', qty: 3 }]).get('v').qty, 5);
  assert.throws(() => posQuantities([{ productId: 'p', variantId: 'v', qty: 2 }, { productId: 'other', variantId: 'v', qty: 1 }]));
  assert.throws(() => posQuantities([{ productId: 'p', variantId: 'v', qty: 70 }, { productId: 'p', variantId: 'v', qty: 40 }]));
  for (const qty of [0, -1, 1.5, Infinity]) assert.throws(() => posQuantities([{ productId: 'p', variantId: 'v', qty }]));
});
test('POS books net cash after change, rejects underpayment and card overcharging', () => {
  const { posPayment } = load('@/lib/commerce/pos');
  const payment = posPayment(1250, 'mixed', 10, 5);
  assert.equal(payment.cashCents, 750);
  assert.equal(payment.cardCents, 500);
  assert.equal(payment.changeCents, 250);
  assert.equal(payment.cashCents + payment.cardCents, 1250);
  assert.throws(() => posPayment(1250, 'card', 0, 13));
  assert.throws(() => posPayment(1250, 'cash', 10, 100));
});
test('dashboard ranges are calendar dates in Baku and reject reversed, impossible and excessive inputs', () => {
  const { resolveDashboardRange } = load('@/lib/dashboard/dateRanges');
  const now = new Date('2026-11-07T21:00:00Z');
  assert.equal(resolveDashboardRange('today', null, null, now).startDate, '2026-11-08');
  assert.equal(resolveDashboardRange('last7', null, null, now).startDate, '2026-11-02');
  assert.equal(resolveDashboardRange('custom', '2026-11-01', '2026-11-07', now).endDate, '2026-11-08');
  for (const [start, end] of [['2026-02-30', '2026-03-01'], ['2026-11-08', '2026-11-07'], ['2020-01-01', '2026-11-07']]) assert.throws(() => resolveDashboardRange('custom', start, end, now));
  assert.throws(() => resolveDashboardRange('unknown', null, null, now));
});
test('legacy health uses the existing pool and monitoring propagates errors without retries', async () => {
  let calls = 0;
  const db = { transaction: async fn => fn('shared-transaction') };
  const sqlClient = async () => { calls++; return []; };
  const api = load('@/lib/db/connectionManager', { [path.resolve('src/lib/db')]: { db, sqlClient, closeDb: async () => {} } });
  assert.equal(api.getDb(), db);
  assert.equal((await api.databaseHealthCheck()).status, 'healthy');
  assert.equal(calls, 1);
  assert.equal(await api.withTransaction(async tx => tx), 'shared-transaction');
  await assert.rejects(api.withMonitoring('fail', async () => { throw new Error('DB unavailable'); }), /DB unavailable/);
  assert.equal(api.getDatabaseStats().failedQueries, 1);
  assert.equal(api.getDatabaseStats().activeConnections, 0);
});
