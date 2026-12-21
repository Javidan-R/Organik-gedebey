const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync, existsSync, statSync } = require('node:fs');
const { resolve, join, dirname } = require('node:path');
const test = require('node:test');
const { runInThisContext } = require('node:vm');
const ts = require('typescript');
const postgres = require('postgres');

function loader(overrides = {}) {
  const modules = new Map();
  function load(file) {
    let path = resolve(file);
    if (!existsSync(path) && existsSync(path + '.ts')) path += '.ts';
    if (statSync(path).isDirectory()) path = join(path, 'index.ts');
    if (modules.has(path)) return modules.get(path).exports;
    const loadedModule = { exports: {} };
    modules.set(path, loadedModule);
    const source = ts.transpileModule(readFileSync(path, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    }).outputText;
    const localRequire = spec => Object.hasOwn(overrides, spec) ? overrides[spec]
      : spec.startsWith('@/') ? load('src/' + spec.slice(2))
      : spec.startsWith('.') ? load(join(dirname(path), spec)) : require(spec);
    runInThisContext('(function(require, module, exports) {' + source + '\n})', { filename: path })(localRequire, loadedModule, loadedModule.exports);
    return loadedModule.exports;
  }
  return load;
}

const today = '2026-12-09';
const load = loader();
const { applyMovement, budgetAllocation, summarize } = load('src/lib/retail/accounting');
const { commandSchema, entrySchema, kindField } = load('src/lib/retail/contracts');

test('money, stock valuation, and validation use exact minor units', () => {
  const initial = applyMovement({ kind: 'receipt', quantity: 30000n, price: 240n, discount: 0n });
  const second = applyMovement({ kind: 'receipt', quantity: 10000n, price: 320n, discount: 0n }, initial);
  const sale = applyMovement({ kind: 'sale', quantity: 24000n, price: 400n, discount: 600n }, second);
  const damage = applyMovement({ kind: 'damage', quantity: 3000n, price: 0n, discount: 0n }, sale);
  assert.equal(sale.amount, 9000n);
  assert.equal(sale.cost, 6240n);
  assert.equal(damage.cost, 780n);
  assert.equal(damage.value, 3380n);
  assert.equal(damage.quantity, 13000n);
  const result = summarize({ revenue: 9000, cogs: 6240, damage: 780, expenses: 1800, stockValue: 3380 });
  assert.equal(result.net, 180);
  assert.equal(result.margin, 30.7);
  assert.equal(result.expenseRatio, 20);
  assert.equal(result.profitRatio, 2);
  assert.deepEqual(budgetAllocation(result.net, 20), { budget: 36, reserve: 144 });
  assert.deepEqual(budgetAllocation(-700, 20), { budget: 0, reserve: 0 });
  assert.equal(summarize({ revenue: 0, cogs: 0, damage: 0, expenses: 100, stockValue: 0 }).margin, null);
  assert.throws(() => applyMovement({ kind: 'sale', quantity: 14000n, price: 400n, discount: 0n }, damage), /stok/);
  assert.throws(() => applyMovement({ kind: 'sale', quantity: 1000n, price: 400n, discount: 500n }, damage), /Endirim/);
  assert.equal(entrySchema.safeParse({ kind: 'expense', day: today, price: '-1', category: 'gas' }).success, false);
  assert.equal(entrySchema.safeParse({ kind: 'expense', day: today, price: '1,25', category: 'gas' }).success, true);
  assert.equal(entrySchema.safeParse({ kind: 'expense', day: today, price: '', category: 'gas' }).success, false);
  assert.equal(kindField.parse('receipt'), 'receipt');
  assert.equal(commandSchema.safeParse({ action: 'close', day: today, requestId: randomUUID(), reason: '  ' }).success, false);
});

test('retail mutations require a verified CSRF token before writing', async () => {
  class AuthError extends Error {}
  const actor = randomUUID();
  let accepted = false;
  let writes = 0;
  const { POST } = loader({
    '@/lib/auth': { AuthError, requireAdminAuth: async () => ({ user: { id: actor } }) },
    '@/lib/csrf': { validateCsrfToken: async () => accepted },
    '@/lib/retail/service': { writeLedger: async (_command, userId) => {
      assert.equal(userId, actor);
      writes++;
    } },
  })('src/app/api/admin/retail/route');
  const request = () => new Request('https://example.invalid/api/admin/retail', {
    method: 'POST',
    body: JSON.stringify({ action: 'close', requestId: randomUUID(), day: today, reason: 'Reconciliation complete' }),
  });
  assert.equal((await POST(request())).status, 403);
  assert.equal(writes, 0);
  accepted = true;
  assert.equal((await POST(request())).status, 200);
  assert.equal(writes, 1);
});

const socket = process.env.RETAIL_TEST_PG_SOCKET;
test('PostgreSQL migration, ledger lifecycle, exports, and closing', { skip: !socket }, async () => {
  const schema = 'retail_test_' + randomUUID().replaceAll('-', '');
  const connection = postgres({
    host: socket, port: Number(process.env.RETAIL_TEST_PG_PORT ?? 5432), database: 'postgres', max: 1, connect_timeout: 5, onnotice: () => {},
  });
  try {
    await connection`CREATE SCHEMA ${connection(schema)}`;
    await connection`SET search_path TO ${connection(schema)}`;
    const migrate = version => connection.unsafe(readFileSync(join('prisma/migrations', version, 'migration.sql'), 'utf8'));
    await migrate('20261209000000_retail_ledger');
    const legacyProduct = randomUUID();
    await connection`INSERT INTO retail_products (id, name, unit, minimum_quantity)
      VALUES (${legacyProduct}, 'Qatıq', 'l', 500)`;
    await connection`INSERT INTO retail_entries (id, kind, day, product_id, quantity, price, amount, stock_quantity, stock_value)
      VALUES (${randomUUID()}, 'receipt', '2026-11-01', ${legacyProduct}, 1250, 200, 250, 1250, 250)`;
    await migrate('20261209000001_retail_workspace');
    const [legacy] = await connection`SELECT quantity::text, price::text FROM retail_entries WHERE product_id = ${legacyProduct}`;
    assert.deepEqual({ ...legacy }, { quantity: '1.250', price: '2.00' });
    const { readLedger, writeLedger, readCostBasis, auditHistory } = loader({ '@/lib/db': { sqlClient: connection } })('src/lib/retail/service');
    await migrate('20261209000002_retail_quick_purchase');
    await migrate('20261209000003_retail_audit_reason');
    const actor = randomUUID();
    const send = (command, requestId = randomUUID()) => writeLedger(commandSchema.parse({ reason: 'Integration test correction', ...command, requestId }), actor, today);
    await send({ action: 'product', name: 'Süd', unit: 'l', category: 'Süd məhsulları', minimum: '0' });
    const empty = await readLedger(today, today, null, 1, '', today);
    const productId = empty.products.find(row => row.name === 'Süd').id;
    const add = (kind, fields, id) => send({ action: 'add', entry: { kind, day: today, note: '', productId, ...fields } }, id);
    const first = randomUUID();
    const firstReceipt = { quantity: '30', price: '2.40', supplier: 'Ferma A' };
    await add('receipt', firstReceipt, first);
    await add('receipt', firstReceipt, first);
    await add('receipt', { quantity: '10', price: '3.20', supplier: 'Ferma B' });
    const sale = randomUUID();
    await add('sale', { quantity: '24', price: '4.00', discount: '6.00' }, sale);
    const basis = await readCostBasis(productId, today);
    assert.deepEqual({ ...basis }, { quantity: '16000', value: '4160' });
    await add('damage', { quantity: '3', category: 'storage' });
    const expense = randomUUID();
    await add('expense', { price: '18.00', category: 'transport' }, expense);
    const report = await readLedger(today, today, null, 1, '', today, true);
    assert.equal(report.entries.length, 5);
    assert.equal(report.summary.net, 180);
    assert.equal(report.summary.grossSales, 9600);
    assert.equal(report.summary.discount, 600);
    assert.equal(report.summary.damageRatio, 7.5);
    assert.equal(report.monthlyNet, 180);
    assert.equal(report.stock.find(row => row.id === productId).value, '3380');
    assert.equal(report.entries.find(row => row.id === first).supplier, 'Ferma A');
    await assert.rejects(send({ action: 'delete', id: first, version: 1 }), /stok/);
    await send({ action: 'edit', id: expense, version: 1, entry: {
      kind: 'expense', day: today, price: '19', category: 'transport', note: '',
    } });
    await assert.rejects(send({ action: 'delete', id: expense, version: 1 }), /dəyişib/);
    await send({ action: 'delete', id: expense, version: 2 });
    await add('stock', { quantity: '0', price: '0' });
    await add('stock', { quantity: '13', price: '2.60' });
    await send({ action: 'close', day: today });
    assert.ok((await auditHistory()).some(row => row.action === 'edit'));
    assert.ok((await auditHistory()).some(row => row.action === 'delete' && row.reason === 'Integration test correction'));
    await assert.rejects(send({ action: 'delete', id: sale, version: 1 }), /bağlanıb/);
    const [snapshot] = await connection`SELECT net_profit::text, budget_new_stock::text FROM retail_daily_snapshots`;
    assert.deepEqual({ ...snapshot }, { net_profit: '19.80', budget_new_stock: '3.96' });
    await connection`INSERT INTO retail_entries (id, kind, day, category, price, amount)
      SELECT gen_random_uuid(), 'expense', ${today}::date, 'transport', 1, 1 FROM generate_series(1, 10001)`;
    await assert.rejects(readLedger(today, today, null, 1, '', today, true), /10 000/);
    const page = await readLedger(today, today, null, 1, '', today);
    assert.equal(page.entries.length, 50);
    assert.equal(page.hasMore, true);
  } finally {
    await connection`DROP SCHEMA IF EXISTS ${connection(schema)} CASCADE`;
    await connection.end({ timeout: 2 });
  }
});
