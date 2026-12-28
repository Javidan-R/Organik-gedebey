// Behavioral regressions: no real database, customer accounts, or emails are touched.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { webcrypto } = require('node:crypto');
function loader(stubs = {}) {
  const cache = new Map();
  function load(name) {
    if (Object.hasOwn(stubs, name)) return stubs[name];
    if (!name.startsWith('@/') && !path.isAbsolute(name)) return require(name);
    const file = name.startsWith('@/') ? path.resolve('src', name.slice(2) + '.ts') : name;
    if (cache.has(file)) return cache.get(file).exports;
    const loadedModule = { exports: {} }; cache.set(file, loadedModule);
    const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
    const local = spec => spec.startsWith('.') ? load(path.resolve(path.dirname(file), spec + '.ts')) : load(spec);
    vm.runInNewContext(`(function(require,module,exports){${output}\n})`, { Response, Request, Headers, URL, TextEncoder, TextDecoder, Date, Intl, Map, Set, console, process, crypto: webcrypto, setTimeout, clearTimeout })(local, loadedModule, loadedModule.exports);
    return loadedModule.exports;
  }
  return load;
}
const ID = '11111111-1111-4111-8111-111111111111';
class AuthError extends Error { constructor(message, status = 401) { super(message); this.status = status; } }
function harness({ rows = [], authenticated = true, stale = false } = {}) {
  const reads = [], filters = [], updates = [], inserts = [];
  const schema = new Proxy({}, { get: (_, table) => new Proxy({}, { get: (_, column) => `${table}.${String(column)}` }) });
  const sql = (strings, ...values) => ({ text: strings.join('?'), values });
  const condition = op => (...values) => ({ op, values });
  const db = {
    select(fields) { const result = rows[reads.length] ?? []; reads.push(fields); let query; query = new Proxy({}, { get: (_, key) => key === 'then' ? (yes, no) => Promise.resolve(result).then(yes, no) : (...args) => { if (key === 'where') filters.push(args[0]); return query; } }); return query; },
    update: () => ({ set: value => ({ where: filter => ({ returning: async () => { updates.push({ value, filter }); return stale ? [] : [{ id: ID, version: '2026-11-24T10:11:12.123456' }]; } }) }) }),
    insert: () => ({ values: value => ({ onConflictDoUpdate: async () => { inserts.push(value); } }) }),
    transaction: fn => fn(db),
  };
  const json = (body, init) => { const response = Response.json(body, init); response.cookies = { set() {}, delete() {} }; return response; };
  const load = loader({
    'next/server': { NextResponse: { json } }, '@/lib/db': { db }, '@/lib/db/schema': schema,
    'drizzle-orm': { sql, eq: condition('eq'), and: condition('and'), gte: condition('gte'), lte: condition('lte'), inArray: condition('inArray'), like: condition('like'), ilike: condition('ilike'), desc: condition('desc'), asc: condition('asc') },
    '@/lib/auth': { AuthError, invalidateUserCache() {}, requireCustomerAuth: async () => { if (!authenticated) throw new AuthError('Login required'); return { user: { id: ID } }; }, requireAuth: async () => { if (!authenticated) throw new AuthError('Login required'); return { user: { id: ID, role: 'ADMIN' } }; } },
    '@/lib/rate-limit': { checkRateLimit: () => ({ allowed: true }), getClientIp: () => 'test', rateLimitResponse: () => ({}) },
    '@/lib/logger': { logger: { error() {} } },
  });
  return { load, reads, filters, updates, inserts };
}
const request = (pathname, body, headers = {}) => { const req = new Request(`https://test${pathname}`, body === undefined ? {} : { method: 'PUT', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }); req.nextUrl = new URL(req.url); return req; };
const profile = { firstName: 'Test', lastName: 'User', phone: '', notifications: { orderUpdates: true, promotions: false, newProducts: false, newsletter: false } };

test('return paths cannot enter private/auth routes through encoded or normalized segments', () => {
  const { safeReturnPath } = loader()('@/lib/auth/contracts');
  for (const input of ['/%61dmin/settings', '/%2561dmin/settings', '/products/../admin', '/products/%2e%2e/api/auth', '/forgot-password', '/%2f%2fevil.test', '/products/%5cadmin']) assert.equal(safeReturnPath(input), '/account', input);
  assert.equal(safeReturnPath('/products?search=kənd%20pendiri#choices'), '/products?search=k%C9%99nd%20pendiri#choices');
  assert.equal(safeReturnPath('/admin/settings?tab=general', '/admin/dashboard', true), '/admin/settings?tab=general');
  assert.equal(safeReturnPath('/admin/../cart', '/admin/dashboard', true), '/admin/dashboard');
});

test('password suggestions satisfy both policies and use fresh secure random values', () => {
  const load = loader(); const { generatePassword } = load('@/lib/auth/password-generator'); const { adminPasswordSchema } = load('@/lib/auth/schemas');
  const passwords = Array.from({ length: 32 }, () => generatePassword());
  assert.equal(new Set(passwords).size, passwords.length);
  for (const password of passwords) { assert.equal(password.length, 20); assert(adminPasswordSchema.safeParse(password).success); }
  assert.throws(() => generatePassword(4)); assert.throws(() => generatePassword(80));
});

test('Baku calendar rolls over independently of the execution host timezone', () => {
  const { bakuCalendarBounds } = loader()('@/lib/analytics/contracts');
  const bounds = bakuCalendarBounds(new Date('2026-10-31T21:20:00Z'));
  assert.equal(bounds.day.toISOString(), '2026-10-31T20:00:00.000Z');
  assert.equal(bounds.month.toISOString(), '2026-10-31T20:00:00.000Z');
});

test('revenue charts use bounded Baku dates and delivered orders in the server aggregation', async () => {
  const h = harness({ rows: [[], [], [], [], [{ productId: 'p', productName: 'Honey', totalSold: '2', totalRevenue: '10.00' }], [], [],
    [{ date: '2026-11-24', revenue: '12.00', orders: '1' }]] });
  const response = await h.load('@/app/api/admin/analytics/dashboard/route').GET(request('/api/admin/analytics/dashboard?period=7d'));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.dailyRevenue, [{ date: '2026-11-24', revenue: 12, orders: 1 }]);
  assert.equal(result.topProducts[0].totalRevenue, 10);
  assert.match(JSON.stringify(h.filters[7]), /DELIVERED/);
  assert.match(JSON.stringify(h.filters[7]), /gte/);
  assert.match(JSON.stringify(h.filters[7]), /lte/);
  assert.match(JSON.stringify(h.reads[7].date), /Asia\/Baku/);
});

test('preference reads return an opaque exact-microsecond version without putting it in the editable profile', async () => {
  const version = '2026-11-24T10:11:12.123456'; const h=harness({rows:[[{...profile,version}],[]]});
  const response=await h.load('@/app/api/account/preferences/route').GET(request('/api/account/preferences')); const body=await response.json();
  assert.equal(body.version,version); assert.equal(response.headers.get('etag'),JSON.stringify(version)); assert.equal(body.preferences.version,undefined);
});

test('stale profile writes return 412 and cannot write notification preferences', async () => {
  const h=harness({stale:true});const response=await h.load('@/app/api/account/preferences/route').PUT(request('/api/account/preferences',profile,{'If-Match':'"2026-11-24T10:11:12.123456"'}));
  assert.equal(response.status,412);assert.equal(h.inserts.length,0);assert.equal(h.updates.length,1);assert(JSON.stringify(h.updates[0].filter).includes(ID));assert(JSON.stringify(h.updates[0].filter).includes('123456'));
});

test('fresh profile writes atomically update notifications and return the next version', async () => {
  const h=harness();const response=await h.load('@/app/api/account/preferences/route').PUT(request('/api/account/preferences',profile,{'If-Match':'"2026-11-24T10:11:12.111111"'}));
  assert.equal(response.status,200);assert.equal(h.inserts.length,1);assert.equal((await response.json()).version,'2026-11-24T10:11:12.123456');
});

test('malformed versions and invalid identity never reach preference writes', async () => {
  const h=harness();assert.equal((await h.load('@/app/api/account/preferences/route').PUT(request('/api/account/preferences',profile,{'If-Match':'wild'}))).status,400);assert.equal(h.updates.length,0);
  const blocked=harness({authenticated:false});assert.equal((await blocked.load('@/app/api/account/preferences/route').PUT(request('/api/account/preferences',profile))).status,401);assert.equal(blocked.updates.length,0);
});

test('profile export is identity-scoped and projects only personal fields', async () => {
  const h=harness({rows:[[{firstName:'Test',lastName:'User',email:'test@example.test'}],[{label:'Home',city:'Baku'}]]});
  const response=await h.load('@/app/api/account/export/route').GET(request('/api/account/export?userId=other'));const body=await response.json();
  assert.equal(response.status,200);assert.equal(body.addresses.length,1);assert.equal(response.headers.get('cache-control'),'private, no-store');assert(response.headers.get('content-disposition').startsWith('attachment;'));
  assert(JSON.stringify(h.filters).includes(ID));assert(!JSON.stringify(h.filters).includes('other'));
  for (const projection of h.reads) for (const key of Object.keys(projection)) assert(!/password|token|secret|role|notes/i.test(key));
  const denied=harness({authenticated:false});assert.equal((await denied.load('@/app/api/account/export/route').GET(request('/api/account/export'))).status,401);assert.equal(denied.reads.length,0);
});

test('presence measurements coalesce reads, use exact scopes and refresh after a heartbeat', async () => {
  const h=harness({rows:[[{count:2}],[{count:5}],[{count:3}],[{count:6}]]});const {getActivitySummary,invalidateActivitySummaries}=h.load('@/lib/activity/server');
  const first=await getActivitySummary('baskets','/baskets/morning');assert.equal(first.activeSessions,2);assert.equal(first.confirmedOrders24h,5);assert.equal(first.path,'/baskets/morning');
  await getActivitySummary('baskets','/baskets/morning');assert.equal(h.reads.length,2);
  invalidateActivitySummaries();const next=await getActivitySummary('baskets','/baskets/morning');assert.equal(next.activeSessions,3);assert.equal(next.confirmedOrders24h,6);assert.equal(h.reads.length,4);
  assert(h.reads[0].count.text.includes('count(distinct'));
});

test('per-page activity cache keys never equal scope-wide visitor counts',()=>{
 const {activityQueryKey}=loader()('@/lib/activity/contracts');assert.notDeepEqual(Array.from(activityQueryKey('baskets')),Array.from(activityQueryKey('baskets','/baskets/morning')));
});

test('order history paginates and filters all real active statuses without exposing internal order notes', async()=>{
 const order={id:ID,orderNumber:'YQ-1',status:'PREPARING',total:'12.00'};
 const h=harness({rows:[[order],[{total:11}],[{total:2}],[{id:'line',orderId:ID,productName:'Honey',qty:1,priceAtOrder:'12.00',subtotal:'12.00'}]]});
 const response=await h.load('@/app/api/account/orders/route').GET(request('/api/account/orders?filter=active&page=2&userId=someone-else'));
 assert.equal(response.status,200);const result=await response.json();assert.equal(result.pagination.totalPages,2);assert.equal(result.orders[0].items.length,1);
 const criteria=JSON.stringify(h.filters);assert(criteria.includes('PREPARING'));assert(criteria.includes('READY_FOR_DELIVERY'));assert(criteria.includes(ID));assert(!criteria.includes('someone-else'));
 assert(!Object.keys(h.reads[0]).some(key=>/adminNotes|cost|courier/i.test(key)));
});
test('order errors never manufacture an empty successful history',async()=>{
 const invalid=harness();assert.equal((await invalid.load('@/app/api/account/orders/route').GET(request('/api/account/orders?page=no'))).status,400);assert.equal(invalid.reads.length,0);
 const denied=harness({authenticated:false});assert.equal((await denied.load('@/app/api/account/orders/route').GET(request('/api/account/orders'))).status,401);assert.equal(denied.reads.length,0);
});

test('direct customer order links and number searches use the authenticated owner scope', async () => {
  const order = { id: ID, orderNumber:'YQ-1',status:'DELIVERED' };
  const h = harness({ rows: [[order], [{total:1}], [{total:1}], []] });
  const response = await h.load('@/app/api/account/orders/route').GET(request(`/api/account/orders?orderId=${ID}&search=YQ-1&userId=other`));
  assert.equal(response.status, 200);
  const criteria = JSON.stringify(h.filters[0]);
  assert(criteria.includes('orders.userId'));
  assert(criteria.includes('orders.id'));
  assert(criteria.includes('YQ-1'));
  assert(!criteria.includes('other'));
});
