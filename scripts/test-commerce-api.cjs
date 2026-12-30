// In-memory repository tests of the real order route and variant resolver.
// COMMERCE_TEST_MODULES=/tmp/yaylaq-commerce-check/node_modules node --test scripts/test-commerce-api.cjs
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const dependencyRequire = process.env.COMMERCE_TEST_MODULES
  ? createRequire(path.join(process.env.COMMERCE_TEST_MODULES, '../package.json')) : require;
const ts = dependencyRequire('typescript');
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const tables = {};
for (const name of ['orders', 'orderItems', 'products', 'productVariants', 'productImages', 'baskets', 'basketVariants', 'basketContents', 'basketExtras', 'basketProducts', 'carts', 'cartItems', 'basketTemplates', 'settings', 'pickupSlots', 'users', 'financeAccounts', 'financeLedger', 'inventoryLogs', 'adminLogs', 'notifications', 'addresses', 'bonusTransactions', 'categories', 'basketMedia']) {
  tables[name] = new Proxy({ name }, { get: (obj, key) => key === 'name' ? obj.name : { table: name, key } });
}
const count = () => ({ aggregate: "count" });
const eq = (column, value) => row => row[column.key] === value;
const and = (...conditions) => row => conditions.filter(Boolean).every(c => c(row));
const inArray = (column, values) => row => values.includes(row[column.key]);
const sql = (strings, ...values) => {
  const text = strings.join('?');
  if (text.includes('coalesce(') && text.includes('AT TIME ZONE')) return row => row.whatsappHandoffAt ?? new Date();
  if (text.includes('booked + 1')) return row => row.booked + 1;
  if (text.includes('booked < capacity')) return row => row.booked < row.capacity;
  if (text.includes('IS NULL')) return row => row[values[0].key] == null;
  if (text.includes('stock >= ')) return row => row.stock >= values[0];
  if (text.includes('stock - ')) return row => row.stock - values[0];
  if (text.includes('stock + ')) return row => row.stock + values[0];
  if (text.includes('GREATEST')) return row => Math.max(0, row.booked - 1);
  if (text.includes('CASE WHEN')) return row => row.status === 'CLOSED' ? 'CLOSED' : 'AVAILABLE';
  if (text.includes(' - ')) return row => row[values[0].key] - values[1];
  if (text.includes(' + ')) return row => row[values[0].key] + values[1];
  if (text.includes(' >= ')) return row => row[values[0].key] >= values[1];
  return () => true;
};
let rows, identity, failReservation, beforeTransaction, csrfAllowed, failItems, readCounts;
class AuthError extends Error { constructor(message, status = 401) { super(message); this.status = status; } }
const db = {
  query: Object.fromEntries(Object.keys(tables).map(name => [name, {
    findFirst: async ({ where, with: relations }) => {
      const row = rows[name].find(where ?? (() => true));
      return row && name === 'orders' && relations ? {
        ...row,
        items: rows.orderItems.filter(i => i.orderId === row.id),
        pickupSlot: rows.pickupSlots.find(slot => slot.id === row.pickupSlotId),
      } : row;
    },
    findMany: async ({ where } = {}) => {
      readCounts[name] = (readCounts[name] ?? 0) + 1;
      return rows[name].filter(where ?? (() => true));
    },
  }])),
  selectDistinctOn(columns, projection) {
    return db.select(projection, columns);
  },
  select(projection, distinctColumns = []) {
    let grouping = [];
    let name, predicate = () => true;
    const query = {
      from(table) { name = table.name; return query; },
      where(condition) { predicate = condition ?? predicate; return query; },
      limit() { return query; }, orderBy() { return query; }, for() { return query; },
      groupBy(...columns) { grouping = columns; return query; },
      then(resolve, reject) {
        const seen = new Set();
        const matches = rows[name].filter(predicate).filter(row => {
          if (!distinctColumns.length) return true;
          const key = JSON.stringify(distinctColumns.map(column => row[column.key]));
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        if (grouping.length) {
          const groups = new Map();
          for (const item of matches) {
            const key = JSON.stringify(grouping.map(column => item[column.key]));
            groups.set(key, [...(groups.get(key) ?? []), item]);
          }
          const result = [...groups.values()].map(items => Object.fromEntries(Object.entries(projection).map(([key, column]) =>
            [key, key === 'count' || key === 'total' ? items.length : key === 'revenue' ? items.reduce((sum, item) => sum + (item.paymentStatus === 'PAID' ? Number(item.total) : 0), 0).toFixed(2) : items[0][column.key]])));
          return Promise.resolve(result).then(resolve, reject);
        }
        const result = projection?.value?.aggregate === 'count' ? [{ value: matches.length }]
          : matches.map(row => projection ? Object.fromEntries(Object.entries(projection).map(([key, column]) => [key, row[column.key]])) : row);
        return Promise.resolve(result).then(resolve, reject);
      },
    };
    return query;
  },
  insert(table) {
    return { values(data) {
      if (table.name === 'orderItems' && failItems) throw new Error('insert failed');
      const inserted = (Array.isArray(data) ? data : [data]).map(value => ({ id: uuid(900 + rows[table.name].length), ...value }));
      rows[table.name].push(...inserted);
      return { returning: async () => inserted, then: (resolve, reject) => Promise.resolve(inserted).then(resolve, reject) };
    } };
  },
  update(table) {
    return { set(values) {
      let predicate = () => true;
      let result;
      const execute = () => {
        if (result) return result;
        result = table.name === 'pickupSlots' && failReservation ? [] : rows[table.name].filter(predicate);
        for (const row of result) {
          const snapshot = { ...row };
          for (const [key, value] of Object.entries(values)) row[key] = typeof value === 'function' ? value(snapshot) : value;
        }
        return result;
      };
      const query = { where(condition) { predicate = condition; return query; },
        returning: async () => execute(), then: (resolve, reject) => Promise.resolve(execute()).then(resolve, reject) };
      return query;
    } };
  },
  delete(table) {
    return { where(predicate) { rows[table.name] = rows[table.name].filter(row => !predicate(row)); return Promise.resolve(); } };
  },
  execute: async () => [],
  transaction: async work => {
    if (beforeTransaction) { const hook = beforeTransaction; beforeTransaction = undefined; hook(); }
    const snapshot = structuredClone(rows);
    try { return await work(db); } catch (error) { rows = snapshot; throw error; }
  },
};
const mocks = {
  // Exercise the actual store actions without a React renderer.
  'zustand': { create: creator => dependencyRequire('zustand/vanilla').createStore(creator) },
  'next/cache': { unstable_cache: fn => fn, revalidateTag: () => {} },
  'next/server': { NextResponse: { json: (body, { status = 200 } = {}) => ({ status, body }) } },
  '@/lib/db': { db }, '@/lib/db/schema': tables,
  'drizzle-orm': { count, eq, and, or: (...conditions) => row => conditions.filter(Boolean).some(c => c(row)), inArray, lt: (column,value) => row => row[column.key] < value, isNull: column => row => row[column.key] == null, notInArray: (column,values) => row => !values.includes(row[column.key]), notLike: (column,value) => row => !String(row[column.key]).startsWith(value.replace('%','')), desc: x => x, asc: x => x, sql, gte: () => () => true, lte: () => () => true },
  '@/lib/auth': { requireAuth: async () => ({ user: identity }), optionalAuth: async () => ({ user: identity }), requireCustomerAuth: async () => { if (!identity) throw new AuthError('Giriş tələb olunur', 401); return { user: identity }; }, AuthError },
  '@/lib/csrf': { requireCsrf: async () => { if (!csrfAllowed) throw new AuthError('CSRF', 403); } },
  '@/lib/logger': { logger: { info() {}, warn() {}, error(...args) { if (process.env.DEBUG_COMMERCE_TESTS) console.error(...args); } } },
  '@/lib/validation': { parsePaginationParams: () => ({ page: 1, limit: 50, offset: 0 }) },
  '@/lib/services/notificationEvents': { NotificationEvents: { orderCreatedBatch: async () => {} } },
};
const modules = new Map();
function load(filename) {
  const absolute = path.resolve(filename);
  if (modules.has(absolute)) return modules.get(absolute).exports;
  const loadedModule = { exports: {} }; modules.set(absolute, loadedModule);
  const source = ts.transpileModule(fs.readFileSync(absolute, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const localRequire = spec => {
    if (mocks[spec]) return mocks[spec];
    if (spec.startsWith('@/')) return load(`src/${spec.slice(2)}.ts`);
    if (spec.startsWith('.')) {
      const target = path.resolve(path.dirname(absolute), spec);
      const alias = '@/' + path.relative(path.resolve('src'), target).replaceAll(path.sep, '/');
      if (mocks[alias]) return mocks[alias];
      return load(fs.existsSync(target + '.ts') ? target + '.ts' : path.join(target, 'index.ts'));
    }
    return dependencyRequire(spec);
  };
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: absolute })(localRequire, loadedModule, loadedModule.exports);
  return loadedModule.exports;
}
const { POST, GET: listOrders } = load('src/app/api/orders/route.ts');
const { GET: readOrder } = load('src/app/api/orders/[id]/route.ts');
const { POST: confirmPickup } = load('src/app/api/pickup-slots/book/route.ts');
const { POST: submitCart } = load('src/app/api/cart/submit/route.ts');
const { GET: readCart, POST: addCart, PATCH: editCart, DELETE: clearCart } = load('src/app/api/cart/route.ts');
const requestTo = (pathname, data) => ({
  url: `http://localhost${pathname}`,
  nextUrl: new URL(`http://localhost${pathname}`),
  headers: new Headers(),
  json: async () => data,
});
const base = () => ({ id: uuid(100), customerName: 'Test Müştəri', customerPhone: '+994501234567',
  deliveryAddress: { kind: 'apartment', complex: 'other', city: 'Bakı', district: 'Yasamal', street: 'Test küçəsi', building: '10', block: '2', apartment: '14' }, paymentMethod: 'CASH_ON_DELIVERY', deliveryMethod: 'delivery',
  items: [{ type: 'product', productId: uuid(1), variantId: uuid(2), productName: 'Fake label', qty: 1 }] });
const post = (body, quote = false) => POST({ url: `http://localhost/api/orders${quote ? `?quote=${quote === true ? '1' : quote}` : ''}`, json: async () => body });
beforeEach(() => {
  rows = Object.fromEntries(Object.keys(tables).map(key => [key, []]));
  readCounts = {};
  identity = { id: uuid(50), role: 'CUSTOMER', type: 'customer', email: 'customer@example.test', name: 'Test Müştəri' };
  failReservation = false;
  csrfAllowed = true; failItems = false;
  beforeTransaction = undefined;
  rows.products = [{ id: uuid(1), name: 'Bal', basePrice: '10.00', archived: false, discountType: 'PERCENTAGE', discountValue: '20' }];
  rows.productVariants = [{ id: uuid(2), productId: uuid(1), name: '250 q', basePrice: '10.00', stock: 3, costPrice: '5', isDefault: true }];
  rows.baskets = [{ id: uuid(3), name: 'Kənd səbəti', archived: false, isActive: true }];
  rows.basketVariants = [{ id: uuid(4), basketId: uuid(3), variant: 'standard', price: '20.00', stock: 2 }];
});
test('customer and courier order scope is enforced before returning details', async () => {
  const other = uuid(99);
  rows.orders.push({ id: uuid(61), userId: identity.id, courierId: other });
  rows.orders.push({ id: uuid(62), userId: other, courierId: identity.id, adminNotes: 'internal' });
  const detail = id => readOrder(requestTo(`/api/orders/${id}`), { params: Promise.resolve({ id }) });
  assert.equal((await detail(uuid(62))).status, 404);
  assert.equal((await detail(uuid(61))).status, 200);

  identity.role = 'COURIER';
  assert.equal((await detail(uuid(61))).status, 404);
  const assigned = await detail(uuid(62));
  assert.equal(assigned.status, 200);
  assert.equal(assigned.body.order.adminNotes, undefined);
  const list = await listOrders(requestTo('/api/orders'));
  assert.deepEqual(list.body.orders.map(order => order.id), [uuid(62)]);
  assert.equal(list.body.statistics, undefined);

  identity = null;
  assert.equal((await detail(uuid(61))).status, 401);
  assert.equal((await listOrders(requestTo('/api/orders'))).status, 401);
});

test('cart edit and clear never create a cart, and revoked sessions cannot access it', async () => {
  assert.equal((await editCart(requestTo(`/api/cart?itemId=${uuid(7)}`, { quantity: 1 }))).status, 404);
  assert.equal((await clearCart(requestTo('/api/cart'))).status, 200);
  assert.equal(rows.carts.length, 0);

  identity = null;
  assert.equal((await readCart(requestTo('/api/cart'))).status, 401);
  assert.equal((await clearCart(requestTo('/api/cart'))).status, 401);
  assert.equal(rows.carts.length, 0);
});

test('cart line limit rejects new entries but allows adding to existing stock', async () => {
  rows.carts.push({ id: uuid(70), userId: identity.id, status: 'active' });
  rows.cartItems.push({ id: uuid(71), cartId: uuid(70), productId: uuid(1), variantId: uuid(2), quantity: 1 });
  for (let index = 0; index < 49; index++) {
    rows.cartItems.push({ id: uuid(300 + index), cartId: uuid(70), customName: 'Custom', quantity: 1 });
  }
  assert.equal((await addCart(requestTo('/api/cart', { customName: 'New custom' }))).status, 409);
  assert.equal((await addCart(requestTo('/api/cart', { productId: uuid(1), variantId: uuid(2), quantity: 1 }))).status, 201);
  assert.equal(rows.cartItems.length, 50);
  assert.equal(rows.cartItems[0].quantity, 2);
});

test('cart reads project public prices without product and variant accounting fields', async () => {
  rows.products[0].supplier = 'internal';
  rows.productImages.push({ productId: uuid(1), url: '/images/product.jpg' });
  rows.productVariants[0].sku = 'internal';
  rows.carts.push({ id: uuid(70), userId: identity.id, status: 'active' });
  rows.cartItems.push({ id: uuid(71), cartId: uuid(70), productId: uuid(1), variantId: uuid(2), quantity: 2 });
  const response = await readCart(requestTo('/api/cart'));
  assert.equal(response.status, 200);
  assert.equal(response.body.total, 16);
  const [line] = response.body.items;
  assert.equal(line.product.supplier, undefined);
  assert.equal(line.variant.costPrice, undefined);
  assert.equal(line.variant.sku, undefined);
  assert.equal(line.image, '/images/product.jpg');
});

test('basket quote requests save the resolved variant, merge equal lines and notify staff', async () => {
  rows.users.push({ id: uuid(89), role: 'ADMIN' });
  const item = { productId: uuid(1), note: 'Eyni qeyd', quantity: 2 };
  const response = await submitCart(requestTo('/api/cart/submit', {
    customerPhone: '+994 (50) 123-45-67',
    items: [item, { ...item, variantId: uuid(2), quantity: 1 }],
  }));
  assert.equal(response.status, 201);
  assert.equal(rows.carts[0].customerPhone, '+994501234567');
  assert.equal(rows.carts[0].customNote, 'Təxmini məbləğ: 24.00 AZN');
  assert.equal(rows.cartItems.length, 1);
  assert.equal(rows.cartItems[0].variantId, uuid(2));
  assert.equal(rows.cartItems[0].quantity, 3);
  assert.equal(rows.notifications[0].type, 'SYSTEM');
});

test('basket quote rejects punctuation-only phones and conflicting duplicate notes', async () => {
  const item = { productId: uuid(1), quantity: 2, note: 'Birinci' };
  assert.equal((await submitCart(requestTo('/api/cart/submit', {
    customerPhone: '(((( )))) ----', items: [item],
  }))).status, 400);
  assert.equal((await submitCart(requestTo('/api/cart/submit', {
    customerPhone: '+994501234567', items: [item, { ...item, note: 'İkinci' }],
  }))).status, 400);
  assert.equal(rows.carts.length, 0);
});

test('pickup confirmation requires an owned checkout order and never increments booked capacity', async () => {
  const orderId = uuid(71);
  const slotId = uuid(72);
  const pickupDate = new Date('2026-12-21T00:00:00+04:00');
  rows.pickupSlots.push({ id: slotId, date: pickupDate, startTime: '10:00', endTime: '11:00', capacity: 3, booked: 1, status: 'AVAILABLE' });
  rows.orders.push({ id: orderId, userId: identity.id, pickupDate, pickupTime: '10:15', pickupSlotId: slotId, pickupStatus: 'PENDING' });
  const payload = { date: '2026-12-21', startTime: '10:15' };
  const confirm = body => confirmPickup(requestTo('/api/pickup-slots/book', body));
  assert.equal((await confirm(payload)).status, 409);
  assert.equal((await confirm({ ...payload, orderId: uuid(74) })).status, 404);
  assert.equal((await confirm({ ...payload, orderId, startTime: '10:30' })).status, 409);
  const existing = await confirm({ ...payload, orderId });
  assert.equal(existing.status, 200);
  assert.equal(existing.body.remaining, 2);
  assert.equal((await confirm({ ...payload, orderId })).status, 200);
  assert.equal(rows.pickupSlots[0].booked, 1);
});

test('checkout ignores client prices, owner and paid/fulfilled status', async () => {
  const data = base(); Object.assign(data, { userId: uuid(99), status: 'DELIVERED', paymentStatus: 'PAID', total: '0.01' });
  data.items[0].priceAtOrder = '0.01';
  const response = await post(data);
  assert.equal(response.status, 201);
  assert.equal(rows.orders[0].total, '7.20');
  assert.equal(rows.orders[0].status, 'PENDING'); assert.equal(rows.orders[0].paymentStatus, 'UNPAID');
  assert.equal(rows.orders[0].userId, identity.id); assert.equal(rows.orderItems[0].productName, 'Bal');
});
test('checkout quote reflects saved policy, counts only this account and does not create an order', async () => {
  rows.settings.push({ key: 'deliveryPolicy', value: { mode: 'percentage', amount: 5, campaignStart: '' } });
  rows.orders.push({ id: uuid(61), userId: uuid(60), status: 'DELIVERED' }, { id: uuid(62), userId: identity.id, status: 'DELIVERED' }, { id: uuid(63), userId: identity.id, status: 'DELIVERED' });
  rows.orders.push({ id: uuid(65), userId: identity.id, status: 'PENDING' });
  const timed = { ...base(), deliveryDate: '2099-01-01T00:00:00+04:00', deliveryTimeSlot: '12:00-14:00' };
  const quote = await post(timed, true);
  assert.equal(quote.status, 200);
  assert.deepEqual(quote.body.price, { subtotal: 800, discount: 80, delivery: 40, total: 760, bonus: 0 });
  assert.equal(rows.orders.length, 4);
  assert.equal(rows.orderItems.length, 0);

  rows.orders.push({ id: uuid(64), userId: identity.id, status: 'DELIVERED' });
  const stale = await post({ ...timed, expectedPrice: quote.body.price });
  assert.equal(stale.status, 409);
  assert.deepEqual(stale.body.price, { subtotal: 800, discount: 0, delivery: 40, total: 840, bonus: 0 });
  assert.equal(rows.orders.length, 5);
  const confirmed = await post({ ...timed, expectedPrice: stale.body.price });
  assert.equal(confirmed.status, 201);
  assert.equal(rows.orders.at(-1).total, '8.40');
  assert.match(rows.orders.at(-1).deliveryAddressText, /bina 10, blok\/giriş 2, mənzil 14/);
});
test('checkout looks up many products and basket packs once per relation', async () => {
  rows.products.push({ id: uuid(7), name: 'Süd', archived: false });
  rows.productVariants.push({ id: uuid(8), productId: uuid(7), name: '1 l', basePrice: '3.00', stock: 6, isDefault: true });
  const data = base();
  data.items.push(
    { ...data.items[0], qty: 2 },
    { type: 'product', productName: 'Süd', productId: uuid(7), variantId: uuid(8), qty: 1 },
    { type: 'basket', basketId: uuid(3), basketVariantId: uuid(4), basketName: 'Səbət', qty: 1 },
  );
  const response = await post(data, true);
  assert.equal(response.status, 200);
  assert.equal(response.body.price.subtotal, 4700);
  for (const relation of ['products', 'productVariants', 'baskets', 'basketVariants']) {
    assert.equal(readCounts[relation], 1, relation);
  }
});

test('checkout rejects an amount beyond the PostgreSQL money column before writing', async () => {
  rows.productVariants[0].basePrice = '99999999.99';
  const data = base();
  data.items[0].qty = 2;
  const response = await post(data);
  assert.equal(response.status, 400);
  assert.match(response.body.error, /məbləği.*həddi/);
  assert.equal(rows.orders.length, 0);
});
test('checkout reprices variants inside the write transaction before accepting a stale quote', async () => {
  const data = base();
  const quote = await post(data, true);
  assert.equal(quote.status, 200);
  beforeTransaction = () => { rows.productVariants[0].basePrice = '15.00'; };
  const result = await post({ ...data, expectedPrice: quote.body.price });
  assert.equal(result.status, 409);
  assert.equal(result.body.price.subtotal, 1200);
  assert.equal(rows.orders.length, 0);
  assert.equal(rows.orderItems.length, 0);
});

test('WhatsApp handoff is recorded with the order and a checkout replay does not duplicate it', async () => {
  const data = { ...base(), whatsappHandoff: true };
  assert.equal((await post(data, true)).status, 200);
  assert.equal(rows.orders.length, 0);
  assert.equal((await post(data)).status, 201);
  assert.ok(rows.orders[0].whatsappHandoffAt instanceof Date);
  assert.equal((await post(data)).status, 201);
  assert.equal((await post({ ...data, whatsappHandoff: false })).status, 201);
  assert.equal(rows.orders.length, 1);
});
test('WhatsApp contact is owner scoped and records the first handoff once', async () => {
  const { POST: contact } = load('src/app/api/account/orders/[id]/whatsapp/route.ts');
  const data = base();
  assert.equal((await post(data)).status, 201);
  assert.equal(rows.orders[0].whatsappHandoffAt, null);
  const ctx = { params: Promise.resolve({ id: data.id }) };
  const customer = identity;
  identity = { ...identity, id: uuid(200) };
  assert.equal((await contact({}, ctx)).status, 404);
  assert.equal(rows.orders[0].whatsappHandoffAt, null);
  identity = customer;
  const handoff = await contact({}, ctx);
  assert.equal(handoff.status, 200);
  assert.match(new URL(handoff.body.url).searchParams.get('text'), /1 × Bal/);
  const firstHandoff = rows.orders[0].whatsappHandoffAt;
  assert.ok(firstHandoff instanceof Date);
  assert.equal((await contact({}, ctx)).status, 200);
  assert.equal(rows.orders[0].whatsappHandoffAt.getTime(), firstHandoff.getTime());
  assert.equal((await post(data)).status, 201);
  assert.equal(rows.orders.length, 1);
});
test('POS retry returns the same receipt and records stock and payment only once', async () => {
  const { POST: sell } = load('src/app/api/sales/route.ts');
  identity.role = 'SELLER';
  rows.financeAccounts.push({ id: uuid(53), type: 'cash' });
  const data = { saleId: uuid(151), items: [{ productId: uuid(1), variantId: uuid(2), qty: 1 }], paymentMethod: 'cash', cashAmount: 10 };
  const first = await sell({ json: async () => data });
  const replay = await sell({ json: async () => data });
  assert.equal(first.status, 201);
  assert.equal(replay.status, 201);
  assert.equal(first.body.receipt.orderNumber, replay.body.receipt.orderNumber);
  assert.equal(rows.orders.length, 1);
  assert.equal(rows.financeLedger.length, 1);
  assert.equal(rows.productVariants[0].stock, 2);
  assert.equal((await sell({ json: async () => ({ ...data, cashAmount: 20 }) })).status, 409);
});
test('staff roles keep seller operations separate and enforce assignment hierarchy', () => {
  const { assignableRoles, sellerCanOpen, WHATSAPP_STAFF_ROLES } = load('src/lib/auth/staff-roles.ts');
  assert.equal(assignableRoles('SUPERADMIN').includes('MANAGER'), true);
  assert.equal(assignableRoles('ADMIN').includes('ADMIN'), false);
  assert.equal(assignableRoles('ADMIN').includes('SELLER'), true);
  assert.deepEqual(assignableRoles('SELLER'), []);
  assert.equal(sellerCanOpen('/admin/settings'), false);
  assert.equal(sellerCanOpen('/admin/sales/new'), true);
  assert.equal(WHATSAPP_STAFF_ROLES.includes('SELLER'), true);
});
test('order views preserve stored Baku pickup windows and use the same transition as the server', () => {
  const { fulfillmentSummary, allowedOrderTransitions, orderStatusLabel } = load('src/lib/commerce/order-view.ts');
  const pickup = fulfillmentSummary({
    pickupDate: '2026-11-27T20:00:00.000Z', pickupSlotId: uuid(3),
    pickupTimeSlot: '09:00-18:00', pickupStatus: 'COLLECTED', deliveryAddressText: 'Özü götürmə',
  });
  assert.match(pickup.detail, /28.*09:00–18:00/);
  assert.equal(pickup.status, 'Mağazadan götürülüb');
  assert.deepEqual(allowedOrderTransitions('READY_FOR_DELIVERY', true), ['DELIVERED', 'CANCELLED']);
  assert.deepEqual(allowedOrderTransitions('READY_FOR_DELIVERY', false), ['OUT_FOR_DELIVERY', 'CANCELLED']);
  assert.equal(orderStatusLabel('DELIVERED', true), pickup.status);
  assert.equal(fulfillmentSummary({
    pickupDate: null, pickupTimeSlot: null, pickupStatus: 'PENDING', deliveryAddressText: 'MİDA, Yasamal, blok 2',
  }).detail, 'MİDA, Yasamal, blok 2');
  const { introductoryOffer } = load('src/lib/commerce/delivery.ts');
  assert.equal(introductoryOffer(2).remaining, 1);
  assert.equal(introductoryOffer(4).remaining, 0);
});
test('basket discount is calculated from server prices without contact details', async () => {
  const items = base().items;
  items[0].priceAtOrder = '0.01';
  const result = await post({ items }, 'basket');
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { subtotal: 800, discount: 80, introOffer: { remaining: 3, limit: 3, percent: 10, freeDeliveryMin: 10 } });
  assert.equal(rows.orders.length, 0);
});
test('MİDA and Kristal delivery needs only the building, block and apartment', async () => {
  for (const [index, complex] of ['mida', 'kristal'].entries()) {
    const data = {
      ...base(), id: uuid(130 + index),
      deliveryAddress: { kind: 'apartment', complex, building: '7', block: '1', apartment: '42' },
    };
    assert.equal((await post(data)).status, 201);
    assert.match(rows.orders.at(-1).deliveryAddressText, /Bakı, Yasamal, bina 7, blok\/giriş 1, mənzil 42/);
  }
});
test('today’s scheduled pickup uses the remaining business window', () => {
  const { pickupOpeningHours, pickupTimeForSlot } = load('src/lib/commerce/pickup.ts');
  const hours = pickupOpeningHours('09:00-18:00');
  assert.deepEqual(hours, { startTime: '09:00', endTime: '18:00' });
  assert.equal(pickupOpeningHours('18:00-09:00'), null);
  const slot = { ...hours, date: new Date('2026-11-27T20:00:00Z'), status: 'AVAILABLE', booked: 0, capacity: 5, metadata: { source: 'working-hours' } };
  assert.equal(pickupTimeForSlot(slot, '2026-11-28', null, new Date('2026-11-28T09:30:10Z')), '13:31');
  assert.throws(() => pickupTimeForSlot(slot, '2026-11-28', null, new Date('2026-11-28T14:00:00Z')));
});
test('known complexes require block and apartment while other addresses require a location', async () => {
  for (const key of ['block', 'apartment']) {
    const data = base();
    data.deliveryAddress.complex = 'mida';
    data.deliveryAddress[key] = ' ';
    assert.equal((await post(data, true)).status, 400);
  }
  const data = base();
  data.deliveryAddress.street = ' ';
  assert.equal((await post(data, true)).status, 400);
  assert.equal(rows.orders.length, 0);
});
test('checkout saves the complete address once and links the next order', async () => {
  const input = { ...base(), saveAddress: true };
  const first = await post(input);
  assert.equal(first.status, 201);
  assert.equal(rows.addresses.length, 1);
  assert.equal(rows.addresses[0].isDefault, true);
  assert.match(rows.addresses[0].street, /blok\/giriş 2, mənzil 14/);
  assert.equal(rows.orders[0].deliveryAddressId, rows.addresses[0].id);
  const next = await post({ ...input, id: uuid(101), deliveryAddressId: rows.addresses[0].id });
  assert.equal(next.status, 201);
  assert.equal(rows.addresses.length, 1);
  assert.equal(rows.orders[1].deliveryAddressId, rows.addresses[0].id);
});
test('free delivery threshold and Baku campaign boundaries use the product subtotal', () => {
  const { checkoutPrice, defaultIntroOffer } = load('src/lib/commerce/delivery.ts');
  const address = { ...base().deliveryAddress, complex: 'mida' };
  const policy = { mode: 'fixed', amount: 3.5, campaignStart: '2026-01-31' };
  const price = (subtotal, time, complex = 'mida') => checkoutPrice(subtotal, 0, policy, { ...address, complex }, new Date(time), { ...defaultIntroOffer, enabled: false });
  assert.equal(price(5000, '2026-01-30T19:59:59Z').delivery, 350);
  assert.equal(price(5001, '2026-01-30T19:59:59Z').delivery, 0);
  assert.equal(price(1000, '2026-01-30T20:00:00Z').delivery, 0);
  assert.equal(price(1000, '2026-02-27T19:59:59Z', 'kristal').delivery, 0);
  assert.equal(price(1000, '2026-02-27T20:00:00Z').delivery, 350);
  assert.equal(price(1000, '2026-02-01T00:00:00Z', 'other').delivery, 350);
});
test('basket price and identity come from the selected catalogue variant', async () => {
  const data = base(); data.items = [{ type: 'basket', basketId: uuid(3), basketVariantId: uuid(4), basketName: 'Fake', priceAtOrder: '0.01', qty: 1 }];
  assert.equal((await post(data)).status, 201);
  assert.equal(rows.orderItems[0].priceAtOrder, '20.00'); assert.equal(rows.orderItems[0].basketName, 'Kənd səbəti');
});
test('mismatched variants and archived products do not create orders', async () => {
  rows.productVariants[0].productId = uuid(9);
  assert.equal((await post(base())).status, 400); assert.equal(rows.orders.length, 0);
  rows.productVariants[0].productId = uuid(1); rows.products[0].archived = true;
  assert.equal((await post(base())).status, 400); assert.equal(rows.orders.length, 0);
});
test('duplicate product lines cannot bypass available stock', async () => {
  const data = base(); data.items[0].qty = 2; data.items.push({ ...data.items[0] });
  assert.equal((await post(data)).status, 409); assert.equal(rows.orders.length, 0);
});
test('custom baskets preserve stock-tracked product lines and charge all extras', async () => {
  const data = base(); data.items = [{ type: 'basket', basketId: null, basketVariantId: null, basketName: 'Custom', qty: 1, priceAtOrder: '0.01', customConfig: {
    basketSize: 'small', theme: 'classic', deliverySpeed: 'express', gifts: ['ribbon'], products: [{ productId: uuid(1), variantId: uuid(2), quantity: 2 }],
  } }];
  assert.equal((await post(data)).status, 201); assert.equal(rows.orders[0].total, '27.00');
  assert.equal(rows.orderItems.length, 2); assert.equal(rows.orderItems[0].qty, 2); assert.equal(rows.orderItems[0].variantId, uuid(2));
  assert.equal(rows.orderItems[1].priceAtOrder, '14.00');
});
test('retrying a checkout UUID creates one order and one set of lines', async () => {
  assert.equal((await post(base())).status, 201); assert.equal((await post(base())).status, 201);
  assert.equal(rows.orders.length, 1); assert.equal(rows.orderItems.length, 1);
});
test('checkout retries reject changed delivery dates and time windows', async () => {
  const data = { ...base(), deliveryDate: '2099-01-02T08:00:00Z', deliveryTimeSlot: '12:00-14:00' };
  assert.equal((await post(data)).status, 201);
  assert.equal((await post({ ...data, deliveryDate: '2099-01-02T12:00:00+04:00' })).status, 201);
  assert.equal((await post({ ...data, deliveryDate: '2099-01-03T08:00:00Z' })).status, 409);
  assert.equal((await post({ ...data, deliveryTimeSlot: '14:00-16:00' })).status, 409);
  assert.equal(rows.orders.length, 1);
  assert.equal((await post({ ...base(), id: uuid(101), deliveryDate: 'invalid' })).status, 400);
});
test('fractional quantities and fabricated custom prices are rejected', async () => {
  const data = base(); data.items[0].qty = 1.5;
  assert.equal((await post(data)).status, 400);
  data.items = [{ type: 'basket', basketName: 'Custom', qty: 1, priceAtOrder: '1' }];
  assert.equal((await post(data)).status, 400);
});

const { PATCH } = load('src/app/api/orders/[id]/status/route.ts');
const { DELETE: deleteOrder } = load('src/app/api/orders/[id]/route.ts');
const { POST: createCustomOrder } = load('src/app/api/admin/orders/custom/route.ts');
const status = async (id, value, cancellationReason, flags = {}) => { const previous = identity; identity = { ...identity, role: 'SUPERADMIN', type: 'admin' }; try { return await PATCH({ json: async () => ({ status: value, cancellationReason, ...flags }) }, { params: Promise.resolve({ id }) }); } finally { identity = previous; } };
test('admin custom order stores accurate totals atomically', async () => {
  const data = { customerName: 'Müştəri', customerPhone: '+994501234567', deliveryMethod: 'delivery', address: 'Bakı, test küçəsi', items: [
    { productName: 'Bal', quantity: 3, price: 0.1 }, { productName: 'Pendir', quantity: 2, price: 2.35 },
  ] };
  const request = { json: async () => data };
  assert.equal((await createCustomOrder(request)).status, 201);
  assert.equal(rows.orders[0].subtotal, '5.00'); assert.equal(rows.orders[0].total, '5.00');
  assert.equal(rows.orderItems[0].subtotal, '0.30'); assert.equal(rows.orderItems[1].subtotal, '4.70');
  rows.orders = []; rows.orderItems = []; failItems = true;
  assert.equal((await createCustomOrder(request)).status, 500);
  assert.equal(rows.orders.length, 0); assert.equal(rows.orderItems.length, 0);
});
test('admin custom order rejects invalid quantities, prices and missing CSRF', async () => {
  const data = { customerName: 'Müştəri', customerPhone: '+994501234567', deliveryMethod: 'pickup', items: [{ productName: 'Bal', quantity: 1, price: 1 }] };
  for (const patch of [{ quantity: 1.5 }, { quantity: 0 }, { price: -1 }, { price: 1.001 }, { price: undefined }]) {
    assert.equal((await createCustomOrder({ json: async () => ({ ...data, items: [{ ...data.items[0], ...patch }] }) })).status, 400);
  }
  csrfAllowed = false;
  assert.equal((await createCustomOrder({ json: async () => data })).status, 403);
  assert.equal(rows.orders.length, 0);
});
test('order deletion preserves financial and stock histories and requires CSRF', async () => {
  await post(base()); const id = rows.orders[0].id;
  const remove = () => deleteOrder({}, { params: Promise.resolve({ id }) });
  csrfAllowed = false; assert.equal((await remove()).status, 403);
  csrfAllowed = true;
  rows.financeLedger.push({ id: uuid(71), refId: id, refKind: 'order', amount: '8.00', type: 'in' });
  assert.equal((await remove()).status, 409); assert.equal(rows.financeLedger.length, 1); assert.equal(rows.orders.length, 1);
  rows.financeLedger = []; rows.inventoryLogs.push({ id: uuid(72), refId: id, refType: 'ORDER' });
  assert.equal((await remove()).status, 409); assert.equal(rows.inventoryLogs.length, 1); assert.equal(rows.orders.length, 1);
  rows.inventoryLogs = []; assert.equal((await remove()).status, 200); assert.equal(rows.orders.length, 0);
});
test('order status writes reject requests without CSRF', async () => {
  await post(base()); csrfAllowed = false;
  assert.equal((await status(rows.orders[0].id, 'CONFIRMED')).status, 403);
  assert.equal(rows.orders[0].status, 'PENDING'); assert.equal(rows.productVariants[0].stock, 3);
});
test('confirmation deducts stock once and unpaid confirmation creates no income', async () => {
  await post(base()); const id = rows.orders[0].id;
  assert.equal((await status(id, 'CONFIRMED')).status, 200);
  assert.equal(rows.productVariants[0].stock, 2);
  assert.equal(rows.financeLedger.length, 0);
  assert.equal((await status(id, 'CONFIRMED')).status, 200);
  assert.equal(rows.productVariants[0].stock, 2);
});
test('confirmation groups matching packs into one inventory journal entry', async () => {
  const data = base();
  data.items.push({ ...data.items[0], qty: 2 });
  await post(data);
  const id = rows.orders[0].id;
  assert.equal((await status(id, 'CONFIRMED')).status, 200);
  assert.equal(rows.productVariants[0].stock, 0);
  assert.equal(rows.inventoryLogs.length, 1);
  assert.equal(rows.inventoryLogs[0].qtyBefore, 3);
  assert.equal(rows.inventoryLogs[0].qtyChange, -3);
  assert.equal((await status(id, 'CANCELLED', 'Sınaq ləğvi')).status, 200);
  assert.equal(rows.productVariants[0].stock, 3);
  assert.equal(rows.inventoryLogs[1].qtyChange, 3);
});

test('insufficient stock rolls back other lines and a stale payment snapshot cannot advance an order', async () => {
  const data = base();
  data.items.push({ type: 'basket', basketId: uuid(3), basketVariantId: uuid(4), basketName: 'Basket', qty: 1 });
  await post(data);
  const id = rows.orders[0].id;
  rows.productVariants[0].stock = 0;
  assert.equal((await status(id, 'CONFIRMED')).status, 409);
  assert.equal(rows.basketVariants[0].stock, 2);
  assert.equal(rows.orders[0].status, 'PENDING');
  rows.productVariants[0].stock = 3;
  beforeTransaction = () => { rows.orders[0].paymentStatus = 'PAID'; };
  assert.equal((await status(id, 'CONFIRMED')).status, 409);
  assert.equal(rows.productVariants[0].stock, 3);
});

test('confirmation rejects a historical line linked to a variant from another product', async () => {
  await post(base());
  rows.orderItems[0].productId = uuid(91);
  const response = await status(rows.orders[0].id, 'CONFIRMED');
  assert.equal(response.status, 409);
  assert.equal(rows.orders[0].status, 'PENDING');
  assert.equal(rows.productVariants[0].stock, 3);
  assert.equal(rows.inventoryLogs.length, 0);
});

test('cancellation after dispatch restores stock once', async () => {
  await post(base()); const id = rows.orders[0].id;
  for (const value of ['CONFIRMED', 'PREPARING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY']) assert.equal((await status(id, value)).status, 200);
  assert.equal((await status(id, 'CANCELLED', 'Müştəri istədi')).status, 409);
  assert.equal(rows.productVariants[0].stock, 2);
  assert.equal((await status(id, 'CANCELLED', 'Müştəri istədi', { stockReturned: true })).status, 200);
  assert.equal(rows.productVariants[0].stock, 3);
  assert.equal((await status(id, 'CANCELLED', 'Müştəri istədi')).status, 200);
  assert.equal(rows.productVariants[0].stock, 3);
});
test('catalogue basket stock is deducted and restored on cancellation', async () => {
  const data = base(); data.items = [{ type: 'basket', basketId: uuid(3), basketVariantId: uuid(4), basketName: 'Basket', qty: 2 }];
  await post(data); const id = rows.orders[0].id;
  assert.equal((await status(id, 'CONFIRMED')).status, 200);
  assert.equal(rows.basketVariants[0].stock, 0);
  assert.equal(rows.baskets[0].stock, 0);
  assert.equal((await status(id, 'CANCELLED', 'Test')).status, 200);
  assert.equal(rows.basketVariants[0].stock, 2);
  assert.equal(rows.baskets[0].stock, 2);
});
test('delivery records cash once and refund reverses the original account', async () => {
  rows.financeAccounts.push({ id: uuid(76), type: 'cash', currency: 'USD' });
  await post(base()); const id = rows.orders[0].id;
  for (const value of ['CONFIRMED', 'PREPARING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY']) assert.equal((await status(id, value)).status, 200);
  assert.equal((await status(id, 'DELIVERED')).status, 409);
  assert.equal(rows.financeLedger.length, 0);
  assert.equal((await status(id, 'DELIVERED', undefined, { paymentReceived: true })).status, 200);
  assert.equal((await status(id, 'DELIVERED')).status, 200);
  assert.equal(rows.orders[0].paymentStatus, 'PAID');
  assert.equal(rows.financeLedger.length, 1);
  assert.notEqual(rows.financeLedger[0].accountId, uuid(76));
  assert.equal(rows.financeAccounts.find(account => account.id === rows.financeLedger[0].accountId).currency, 'AZN');
  assert.equal((await status(id, 'REFUNDED', 'Test')).status, 409);
  assert.equal((await status(id, 'REFUNDED', 'Test', { refundCompleted: true })).status, 200);
  assert.equal(rows.orders[0].paymentStatus, 'REFUNDED');
  assert.equal(rows.financeLedger.length, 2);
  assert.equal(rows.financeLedger[0].accountId, rows.financeLedger[1].accountId);
  assert.equal(rows.financeLedger[0].amount, rows.financeLedger[1].amount);
});
test('illegal order transitions do not change inventory', async () => {
  await post(base()); const id = rows.orders[0].id;
  assert.equal((await status(id, 'DELIVERED')).status, 400);
  assert.equal(rows.productVariants[0].stock, 3);
});
const { useBasketStore } = load('src/stores/basketStore.ts');
test('real Zustand basket store enforces stock and rejects non-integral quantities', () => {
  const store = useBasketStore.getState(); store.clearAll();
  const item = { basketId: uuid(3), variantId: uuid(4), basketName: 'Basket', variantName: 'standard', stock: 2, price: 0.1, contents: [], extras: [], image: '/placeholder.jpg' };
  store.addItem(item); store.addItem(item); store.addItem(item);
  assert.equal(useBasketStore.getState().items[0].quantity, 2);
  store.updateQuantity(item.basketId, item.variantId, 1.5);
  assert.equal(useBasketStore.getState().items[0].quantity, 2);
  store.incrementItem(item.basketId, item.variantId);
  assert.equal(useBasketStore.getState().items[0].quantity, 2);
  assert.equal(store.totalPrice(), 0.2);
  store.clearAll(); store.addItem({ ...item, stock: 0 }); store.addItem({ ...item, quantity: NaN });
  assert.equal(useBasketStore.getState().items.length, 0);
});

function pickupOrder() {
  rows.pickupSlots.push({ id: uuid(70), date: new Date('2099-01-01T00:00:00Z'), startTime: '09:00:00', endTime: '11:00:00', booked: 0, capacity: 1, status: 'AVAILABLE' });
  return { ...base(), deliveryMethod: 'pickup', pickupDate: '2099-01-01', pickupTime: '09:00', pickupSlotId: uuid(70) };
}
test('pickup completion skips courier dispatch and releases capacity once', async () => {
  assert.equal((await post(pickupOrder())).status, 201);
  const id = rows.orders[0].id;
  assert.equal(rows.pickupSlots[0].booked, 1);
  assert.equal(rows.orders[0].estimatedReadyAt.toISOString(), '2099-01-01T05:00:00.000Z');
  for (const value of ['CONFIRMED', 'PREPARING', 'READY_FOR_DELIVERY']) assert.equal((await status(id, value)).status, 200);
  assert.equal((await status(id, 'OUT_FOR_DELIVERY')).status, 400);
  assert.equal((await status(id, 'DELIVERED', undefined, { paymentReceived: true })).status, 200);
  assert.equal(rows.pickupSlots[0].booked, 0);
  assert.equal(rows.orders[0].pickupStatus, 'COLLECTED');
  await status(id, 'DELIVERED'); assert.equal(rows.pickupSlots[0].booked, 0);
});
test('pickup expiry requires the agreed window to have ended and releases stock and slot', async () => {
  assert.equal((await post(pickupOrder())).status, 201);
  const id = rows.orders[0].id;
  for (const value of ['CONFIRMED', 'PREPARING', 'READY_FOR_DELIVERY']) assert.equal((await status(id, value)).status, 200);
  assert.equal((await status(id, 'CANCELLED', undefined, { pickupStatus: 'EXPIRED' })).status, 409);
  rows.orders[0].pickupDate = new Date('2000-01-01T05:00:00Z');
  assert.equal((await status(id, 'CANCELLED', undefined, { pickupStatus: 'EXPIRED' })).status, 200);
  assert.equal(rows.orders[0].pickupStatus, 'EXPIRED');
  assert.equal(rows.pickupSlots[0].booked, 0);
  assert.equal(rows.productVariants[0].stock, 3);
});
test('pickup reservation failure rolls back before creating an order', async () => {
  const data = pickupOrder(); failReservation = true;
  assert.equal((await post(data)).status, 409);
  assert.equal(rows.orders.length, 0); assert.equal(rows.pickupSlots[0].booked, 0);
});
test('pickup checkout rechecks changed slot details inside its transaction', async () => {
  for (const change of [
    slot => { slot.isHoliday = true; },
    slot => { slot.isLunchBreak = true; },
    slot => { slot.startTime = '10:00:00'; },
    slot => { slot.date = new Date('2099-01-02T00:00:00Z'); },
  ]) {
    rows.pickupSlots = []; rows.orders = []; rows.orderItems = [];
    const data = pickupOrder();
    beforeTransaction = () => change(rows.pickupSlots[0]);
    assert.equal((await post(data)).status, 409);
    assert.equal(rows.orders.length, 0);
    assert.equal(rows.pickupSlots[0].booked, 0);
  }
});
test('pickup checkout snapshots the current slot window when it changes', async () => {
  const data = pickupOrder();
  beforeTransaction = () => { rows.pickupSlots[0].endTime = '12:00:00'; };
  assert.equal((await post(data)).status, 201);
  assert.equal(rows.orders[0].pickupTimeSlot, '09:00-12:00');
  assert.equal(rows.pickupSlots[0].booked, 1);
});
test('pickup cancellation releases capacity and does not restore unreserved inventory', async () => {
  await post(pickupOrder()); const id = rows.orders[0].id;
  assert.equal((await status(id, 'CANCELLED', 'Test')).status, 200);
  assert.equal(rows.pickupSlots[0].booked, 0); assert.equal(rows.productVariants[0].stock, 3);
});

const tableCheckout = (templateId) => ({ ...base(), items: [{ type: 'basket', basketId: null, basketVariantId: null,
  basketName: 'Səhər süfrəsi', qty: 1, priceAtOrder: '0.01', customConfig: { kind: 'table', templateId, tableName: 'Səhər süfrəsi',
    basketSize: 'family', theme: 'classic', gifts: [], deliverySpeed: 'standard',
    products: [{ productId: uuid(1), variantId: uuid(2), quantity: 2 }] } }] });
test('table checkout makes one order with authoritative prices, no packaging fee, and a replayable intent', async () => {
  const request = tableCheckout();
  assert.equal((await post(request)).status, 201);
  assert.equal(rows.orders.length, 1);
  assert.equal(rows.orders[0].subtotal, '16.00');
  assert.equal(rows.orders[0].total, '14.40');
  assert.equal(rows.orderItems[0].variantId, uuid(2));
  assert.equal(rows.orderItems[0].qty, 2);
  assert.equal(rows.orderItems[1].priceAtOrder, '0.00');
  assert.match(rows.orderItems[1].basketName, /Süfrə dəsti/);
  assert.equal((await post(request)).status, 201);
  assert.equal(rows.orders.length, 1);
  assert.equal(rows.orderItems.length, 2);
});
test('table checkout validates active template composition and rejects edited or hidden selections', async () => {
  rows.basketTemplates = [{ id: uuid(80), isActive: true, isPublic: true, config: { placement: 'home-table', products: [{ productId: uuid(1), productVariantId: uuid(2), quantity: '2' }] } }];
  const request = tableCheckout(uuid(80));
  assert.equal((await post(request)).status, 201);
  rows.orders = []; rows.orderItems = [];
  rows.basketTemplates[0].config.products[0].quantity = '1';
  assert.equal((await post(request)).status, 409);
  assert.equal(rows.orders.length, 0);
  rows.basketTemplates[0].isPublic = false;
  assert.equal((await post(request)).status, 409);
});
test('table sets cannot bypass stock limits or smuggle packaging extras', async () => {
  const request = tableCheckout();
  request.items[0].qty = 2;
  assert.equal((await post(request)).status, 409);
  assert.equal(rows.orders.length, 0);
  request.items[0].qty = 1;
  request.items[0].customConfig.gifts = ['ribbon'];
  assert.equal((await post(request)).status, 400);
});
const { createTemplateSchema } = load('src/lib/validations/tableTemplate.ts');
test('template schema preserves home placement, product variants, quantities and visibility', () => {
  const input = { name: 'Kənd səhəri', slug: 'kend-seheri', image: '/images/home/table.jpg', isActive: false, isPublic: false,
    config: { placement: 'home-table', occasion: 'breakfast', products: [{ productId: uuid(1), productVariantId: uuid(2), quantity: '2' }] } };
  const parsed = createTemplateSchema.parse(input);
  assert.equal(parsed.config.placement, 'home-table');
  assert.equal(parsed.config.products[0].quantity, '2');
  assert.equal(parsed.isActive, false);
  assert.equal(parsed.isPublic, false);
  assert.equal(createTemplateSchema.safeParse({ ...input, config: { ...input.config, products: [] } }).success, false);
  assert.equal(createTemplateSchema.safeParse({ ...input, config: { ...input.config, products: [input.config.products[0], input.config.products[0]] } }).success, false);
  assert.equal(createTemplateSchema.safeParse({ ...input, config: { ...input.config, products: [{ ...input.config.products[0], quantity: '1.5' }] } }).success, false);
});

const { basketVariantsWriteSchema } = load('src/lib/validations/variantSchemas.ts');
const { planBasketVariants } = load('src/lib/commerce/variant-edit-plan.ts');
const { writeBasketVariants, writeBasketComposition } = load('src/lib/services/basketVariantService.ts');
const { basketOffer } = load('src/lib/commerce/basket-offer.ts');
const { productOffer } = load('src/lib/commerce/product-offer.ts');
test('basket variant contract normalizes form contents, decimal commas and nullable fields', () => {
  const [value] = basketVariantsWriteSchema.parse([{ variant: 'standard', price: '12,50', originalPrice: null, gift: null, stock: 0, contents: [' Bal ', { content: 'Yağ' }], extras: [] }]);
  assert.equal(value.price, '12.50'); assert.deepEqual(value.contents.map(c => c.content), ['Bal', 'Yağ']);
  for (const patch of [{ stock: 1.5 }, { price: '-1' }, { price: '1.234' }, { price: 1.234 }, { originalPrice: '10' }, { contents: [' '] }]) {
    assert.equal(basketVariantsWriteSchema.safeParse([{ variant: 'standard', price: '12', ...patch }]).success, false);
  }
  assert.equal(basketVariantsWriteSchema.safeParse([{ variant: 'standard', price: 1 }, { variant: 'standard', price: 2 }]).success, false);
});
test('package edits preserve referenced UUIDs and omitted stock and contents', async () => {
  rows.orderItems.push({ basketVariantId: uuid(4) });
  rows.basketContents.push({ basketVariantId: uuid(4), content: 'Bal' });
  await db.transaction(tx => writeBasketVariants(tx, uuid(3), basketVariantsWriteSchema.parse([{ id: uuid(90), variant: 'standard', price: '22' }])));
  assert.equal(rows.basketVariants.length, 1); assert.equal(rows.basketVariants[0].id, uuid(4));
  assert.equal(rows.basketVariants[0].stock, 2); assert.equal(rows.basketContents[0].content, 'Bal');
  assert.equal(rows.baskets[0].stock, 2); assert.equal(rows.orderItems[0].basketVariantId, uuid(4));
});
test('referenced package removal and stale inventory edits roll back', async () => {
  rows.orderItems.push({ basketVariantId: uuid(4) });
  await assert.rejects(db.transaction(tx => writeBasketVariants(tx, uuid(3), basketVariantsWriteSchema.parse([{ variant: 'premium', price: '30' }]))), e => e.status === 409);
  assert.equal(rows.basketVariants[0].id, uuid(4));
  rows.basketVariants[0].updatedAt = new Date('2026-01-02T00:00:00Z');
  await assert.rejects(db.transaction(tx => writeBasketVariants(tx, uuid(3), basketVariantsWriteSchema.parse([{ id: uuid(4), variant: 'standard', price: '20', stock: 99, updatedAt: '2026-01-01T00:00:00Z' }]))), e => e.status === 409);
  assert.equal(rows.basketVariants[0].stock, 2);
});
test('variant identity cannot be reassigned across products or package kinds', async () => {
  assert.throws(() => planBasketVariants([{ id: uuid(4), variant: 'standard' }], [{ id: uuid(4), variant: 'premium' }], [], () => uuid(9)), e => e.status === 409);
  rows.basketVariants.push({ id: uuid(5), basketId: uuid(9), variant: 'econom' });
  await assert.rejects(db.transaction(tx => writeBasketVariants(tx, uuid(3), basketVariantsWriteSchema.parse([{ id: uuid(5), variant: 'econom', price: '10' }]))));
  await assert.rejects(db.transaction(tx => writeBasketComposition(tx, uuid(3), [{ productId: uuid(1), productVariantId: uuid(99), quantity: '1', unit: 'ədəd' }])));
  await assert.rejects(db.transaction(tx => writeBasketComposition(tx, uuid(3), [{ productId: uuid(1), productVariantId: uuid(2), basketVariantId: uuid(5), quantity: '1', unit: 'ədəd' }])));
});
test('offers skip exhausted defaults and never replace an explicitly missing selection', () => {
  const variants = [{ id: 'a', isDefault: true, stock: 0, price: 10 }, { id: 'b', stock: 3, price: 20 }];
  assert.equal(productOffer({ variants }).variant.id, 'b');
  assert.equal(productOffer({ variants }, 'missing').available, false);
  assert.equal(productOffer({ variants: [...variants].reverse() }, 'b').price, 20);
  assert.equal(productOffer({ variants: [{ id: 'bad', stock: 5, price: NaN }] }).available, false);
  const packages = { discount: 90, variants: [{ id: 'a', variant: 'standard', stock: 0, price: '10' }, { id: 'b', variant: 'premium', stock: 2, price: '20', originalPrice: '25' }] };
  assert.equal(basketOffer(packages).variant.id, 'b'); assert.equal(basketOffer(packages).discountPercent, 20);
  assert.equal(basketOffer(packages, 'missing').available, false);
});
test('editing a package between confirmation and cancellation keeps inventory restoration linked', async () => {
  const data = base(); data.items = [{ type: 'basket', basketId: uuid(3), basketVariantId: uuid(4), basketName: 'Basket', qty: 2 }];
  assert.equal((await post(data)).status, 201); const id = rows.orders[0].id;
  assert.equal((await status(id, 'CONFIRMED')).status, 200);
  await db.transaction(tx => writeBasketVariants(tx, uuid(3), basketVariantsWriteSchema.parse([{ variant: 'standard', price: '23', contents: ['Yeni tərkib'] }])));
  assert.equal(rows.basketVariants[0].stock, 0);
  assert.equal((await status(id, 'CANCELLED', 'Test')).status, 200);
  assert.equal(rows.basketVariants[0].id, uuid(4)); assert.equal(rows.basketVariants[0].stock, 2);
  assert.equal(rows.orderItems[0].priceAtOrder, '20.00');
});
test('package composition maps draft IDs to stable package IDs and explicit empty lists clear contents', async () => {
  rows.basketContents.push({ basketVariantId: uuid(4), content: 'Old' });
  const result = await db.transaction(tx => writeBasketVariants(tx, uuid(3), basketVariantsWriteSchema.parse([{ id: uuid(90), variant: 'standard', price: '20', contents: [] }])));
  await db.transaction(tx => writeBasketComposition(tx, uuid(3), [{ productId: uuid(1), productVariantId: uuid(2), basketVariantId: uuid(90), quantity: '2', unit: 'ədəd' }], result.aliases));
  assert.equal(rows.basketProducts[0].basketVariantId, uuid(4)); assert.equal(rows.basketProducts[0].productVariantId, uuid(2));
  assert.equal(rows.basketContents.length, 0);
});

test('implicit basket selection matches storefront and fabricated package IDs cannot fall back', async () => {
  rows.basketVariants[0].stock = 0;
  rows.basketVariants.push({ id: uuid(5), basketId: uuid(3), variant: 'premium', price: '25', stock: 2 });
  const data = base(); data.items = [{ type: 'basket', basketId: uuid(3), basketName: 'Basket', qty: 1 }];
  assert.equal((await post(data)).status, 201); assert.equal(rows.orderItems[0].basketVariantId, uuid(5));
  const invalid = { ...data, id: uuid(102), items: [{ ...data.items[0], basketVariantId: 'custom-fabricated' }] };
  assert.equal((await post(invalid)).status, 400); assert.equal(rows.orders.length, 1);
});

test('confirmed physical refund restores stock once and reverses the payment once', async () => {
  await post(base()); const id = rows.orders[0].id;
  for (const value of ['CONFIRMED', 'PREPARING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY']) assert.equal((await status(id, value)).status, 200);
  assert.equal((await status(id, 'DELIVERED', undefined, { paymentReceived: true })).status, 200);
  assert.equal(rows.productVariants[0].stock, 2);
  assert.equal((await status(id, 'REFUNDED', 'Qaytarılan məhsul', { refundCompleted: true, stockReturned: true })).status, 200);
  assert.equal(rows.productVariants[0].stock, 3);
  assert.equal((await status(id, 'REFUNDED', 'Qaytarılan məhsul', { refundCompleted: true, stockReturned: true })).status, 200);
  assert.equal(rows.productVariants[0].stock, 3);
  assert.equal(rows.financeLedger.length, 2);
});

test('a checkout review with an already committed request ID returns the existing order after stock changes', async () => {
  const body = base();
  assert.equal((await post(body)).status, 201);
  rows.productVariants[0].stock = 0;
  const recovered = await post(body, true);
  assert.equal(recovered.status, 201);
  assert.equal(recovered.body.order.id, rows.orders[0].id);
  assert.equal(rows.orders.length, 1);
});

test('admin compact view counts items, preserves stage totals, and filters the stale queue', async () => {
  identity.role = 'ADMIN';
  const older = new Date(Date.now() - 61 * 60_000);
  const newer = new Date();
  rows.orders.push(
    { id: uuid(81), status: 'PENDING', updatedAt: older, total: '10.00', paymentStatus: 'UNPAID' },
    { id: uuid(82), status: 'PENDING', updatedAt: newer, total: '20.00', paymentStatus: 'UNPAID' },
    { id: uuid(83), status: 'DELIVERED', updatedAt: newer, total: '30.00', paymentStatus: 'PAID' },
  );
  rows.orderItems.push({ id: uuid(91), orderId: uuid(81) }, { id: uuid(92), orderId: uuid(81) });
  const report = await listOrders(requestTo('/api/orders?view=summary&status=PENDING'));
  assert.equal(report.status, 200);
  assert.equal(report.body.pagination.total, 2);
  assert.equal(report.body.stageCounts.find(row => row.status === 'DELIVERED').count, 1);
  assert.equal(report.body.orders.find(row => row.id === uuid(81))._count.items, 2);
  const stale = await listOrders(requestTo('/api/orders?view=summary&attention=stale'));
  assert.equal(stale.status, 200);
  assert.deepEqual(stale.body.orders.map(order => order.id), [uuid(81)]);
});
