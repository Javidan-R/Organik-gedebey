const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const dependencies = process.env.TEST_MODULES ? createRequire(path.join(process.env.TEST_MODULES, '../package.json')) : require;
const ts = dependencies('typescript');
function loader(stubs = {}) {
  const cache = new Map();
  const load = name => {
    if (Object.hasOwn(stubs, name)) return stubs[name];
    const filename = name.startsWith('@/') ? path.resolve('src', name.slice(2) + '.ts') : name;
    if (!filename.endsWith('.ts')) return dependencies(filename);
    if (cache.has(filename)) return cache.get(filename).exports;
    const loadedModule = { exports: {} }; cache.set(filename, loadedModule);
    const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const local = spec => spec.startsWith('.') ? load(path.resolve(path.dirname(filename), spec + '.ts')) : load(spec);
    vm.runInNewContext(`(function(require,module,exports){${code}\n})`, { Response, Request, Headers, URL, Date, Map, Set, TextEncoder, console, process, setTimeout, clearTimeout })(local, loadedModule, loadedModule.exports);
    return loadedModule.exports;
  };
  return load;
}
class AuthError extends Error { constructor(message, status = 401) { super(message); this.status = status; } }
const id = '11111111-1111-4111-8111-111111111111';
function harness({ rows = [], authenticated = true, allowWrite = true } = {}) {
  const filters = [], selects = [], writes = [], groups = [];
  const schema = new Proxy({}, { get: (_, table) => new Proxy({}, { get: (_, column) => ({ table, column }) }) });
  const sql = (strings, ...values) => ({ text: strings.join('?'), values });
  const condition = op => (...values) => ({ op, values });
  const db = { select: fields => {
    const result = rows[selects.length] ?? []; selects.push(fields);
    let chain;
    chain = new Proxy({}, { get: (_, method) => method === 'then' ? (ok, fail) => Promise.resolve(result).then(ok, fail) : (...args) => { if (method === 'where') filters.push(args[0]); if (method === 'groupBy') groups.push(args); return chain; } });
    return chain;
  }, update: table => ({ set: values => ({ where: filter => ({ returning: async () => { writes.push({ table, values, filter }); return [{ id }]; } }) }) }),
  insert: table => ({ values: values => ({ onConflictDoUpdate: async () => { writes.push({ table, values }); } }) }) };
  const json = (body, options) => { const response = Response.json(body, options); response.cookies = { delete() {} }; return response; };
  const load = loader({
    'next/server': { NextResponse: { json } }, '@/lib/db': { db }, '@/lib/db/schema': schema,
    'drizzle-orm': { sql, eq: condition('eq'), and: condition('and'), gte: condition('gte'), lte: condition('lte'), asc: condition('asc'), desc: condition('desc'), notLike: condition('notLike') },
    '@/lib/auth': { AuthError, invalidateUserCache() {}, requireCustomerAuth: async () => { if (!authenticated) throw new AuthError('Login required'); return { user: { id } }; }, requireAuth: async (_req, roles) => { if (!authenticated) throw new AuthError('Login required'); if (!allowWrite && !roles.includes('MANAGER')) throw new AuthError('Forbidden',403); return { user: { id } }; } },
    '@/lib/csrf': { requireCsrf: async () => {} },
    '@/lib/auth/jwt': { COOKIE_CUSTOMER: 'session' },
    '@/lib/rate-limit': { checkRateLimit: () => ({ allowed: true }), getClientIp: () => 'test' },
    '@/lib/logger': { logger: { error() {} } },
    'bcryptjs': { compare: async (password, hash) => hash === `hash:${password}` },
  });
  return { load, filters, selects, writes, groups };
}
const request = (url, body, method='GET') => { const req = new Request(url, body === undefined ? {} : { method, headers: { 'content-type':'application/json' }, body:JSON.stringify(body) }); req.nextUrl=new URL(url); return req; };

test('analytics cron rejects missing secret and protects manual writes with CSRF and valid dates', async () => {
  const previous = process.env.CRON_SECRET;
  delete process.env.CRON_SECRET;
  let writes = 0, csrfAllowed = false;
  try {
    const load = loader({
      'next/server': { NextResponse: { json: (body, options) => Response.json(body, options) } },
      '@/lib/db/repositories/analyticsRepository': { recomputeDaySnapshot: async () => { writes++; return {}; } },
      '@/lib/cache/dashboardCache': { invalidateDashboardCache: async () => {} },
      '@/lib/auth': { AuthError, requireAuth: async () => ({}) },
      '@/lib/csrf': { requireCsrf: async () => { if (!csrfAllowed) throw new AuthError('CSRF', 403); } },
      '@/lib/logger': { logger: { error() {} } },
    });
    const route = load(path.resolve('src/app/api/cron/analytics/route.ts'));
    const forged = new Request('http://localhost/api/cron/analytics', { headers: { authorization: 'Bearer undefined' } });
    assert.equal((await route.GET(forged)).status, 401);
    assert.equal((await route.POST(request('http://localhost/api/cron/analytics', { date: '2026-02-01' }, 'POST'))).status, 403);
    csrfAllowed = true;
    assert.equal((await route.POST(request('http://localhost/api/cron/analytics', { date: '2026-02-30' }, 'POST'))).status, 400);
    assert.equal(writes, 0);
    assert.equal((await route.POST(request('http://localhost/api/cron/analytics', { date: '2026-02-01' }, 'POST'))).status, 200);
    assert.equal(writes, 1);
  } finally {
    if (previous === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = previous;
  }
});

test('analytics windows are bounded, deterministic and do not mutate the clock', () => {
  const { analyticsWindow } = loader()('@/lib/analytics/contracts');
  const now = new Date('2026-11-09T00:00:00Z');
  assert.equal(analyticsWindow('7d',now).start.toISOString(),'2026-11-02T00:00:00.000Z');
  assert.equal(analyticsWindow('month',now).start.toISOString(),'2026-10-10T00:00:00.000Z');
  assert.equal(analyticsWindow('all',now).start,undefined);
  assert.equal(now.toISOString(),'2026-11-09T00:00:00.000Z');
  assert.throws(()=>analyticsWindow('infinite',now));
});
test('settings reject bad money, colors, reserved keys, fabricated stats and executable links', () => {
  const { settingsPatchSchema } = loader()('@/lib/settings/contracts');
  assert.equal(settingsPatchSchema.safeParse({siteTitle:'Yaylaq',shippingFee:3,vatRate:.18,primaryColor:'#336644',heroButtonLink:'/products'}).success,true);
  for(const patch of [{shippingFee:-1},{vatRate:18},{primaryColor:'green'},{contactEmail:'bad'},{topBannerEnabled:'yes'},{'customer.preferences.private':{}},{stats:[{value:'5000+'}]},{heroButtonLink:'javascript:alert(1)'},{navItems:[{href:'data:text/html,bad'}]},JSON.parse('{"__proto__":{}}')]) assert.equal(settingsPatchSchema.safeParse(patch).success,false,JSON.stringify(patch));
});
test('homepage settings validate the carousel interval and custom image URLs', () => {
  const { settingsPatchSchema } = loader()('@/lib/settings/contracts');
  const { publicSettingKeys } = loader()('@/lib/public-settings');
  assert.equal(settingsPatchSchema.safeParse({
    heroCarouselAutoplay: false, heroCarouselSeconds: 8,
    heroSpotlightEnabled: true, heroSlideProductIds: { pasture: id },
    heroSceneImages: { breakfast: '/images/home/yaylaq-breakfast-v2.jpg' },
    homeVillageTitle: 'Dağ yolu', homeStoryCards: { gift: { title: 'Sovqat' } },
  }).success, true);
  for (const patch of [{ heroCarouselSeconds: 1 }, { heroCarouselSeconds: 21 }, { heroSceneImages: { gift: '//example.com/file' } }, { heroSlideProductIds: { gift: 'invalid' } }]) {
    assert.equal(settingsPatchSchema.safeParse(patch).success, false);
  }
  assert.ok(publicSettingKeys.includes('heroSceneImages'));
  assert.ok(publicSettingKeys.includes('heroSlideProductIds'));
  assert.ok(publicSettingKeys.includes('homeVillageTitle'));
  assert.ok(publicSettingKeys.includes('homeStoryCards'));
});
test('customer statistics use the validated identity and delivered orders as the spending denominator', async () => {
  const h=harness({rows:[[{totalOrders:10,deliveredOrders:4,activeOrders:3,cancelledOrders:3,totalSpent:'50.00'}],[{loyaltyPoints:20}],[{count:'2'}]]});
  const response=await h.load('@/app/api/account/analytics/route').GET(request('https://test/api/account/analytics?period=month&userId=someone-else'));
  assert.equal(response.status,200);const data=await response.json();assert.equal(data.analytics.averageOrderValue,12.5);assert.equal(data.analytics.totalOrders,10);assert.equal(data.analytics.addressCount,2);assert.equal(response.headers.get('cache-control'),'private, no-store');
  const serialized=JSON.stringify(h.filters);assert(serialized.includes(id));assert(!serialized.includes('someone-else'));
  assert(Object.values(h.selects[0]).some(value=>value.text?.includes("where ? = 'DELIVERED'")));
});
test('private analytics do not query or manufacture zeroes on an invalid session', async () => {
  const h=harness({authenticated:false});const response=await h.load('@/app/api/account/analytics/route').GET(request('https://test/api/account/analytics'));
  assert.equal(response.status,401);assert.equal(h.selects.length,0);assert.equal((await response.json()).analytics,undefined);
});
test('admin average revenue divides by delivered orders, not all order statuses', async () => {
  const h=harness({rows:[[{totalRevenue:'100',totalOrders:10,deliveredOrders:2,confirmedOrders:7,cancelledOrders:2}],[{count:3}],[{count:9}],[],[],[],[],[]]});
  const response=await h.load('@/app/api/admin/analytics/dashboard/route').GET(request('https://test/api/admin/analytics/dashboard?period=7d'));
  assert.equal(response.status,200);const data=await response.json();assert.equal(data.metrics.avgOrderValue,50);assert.equal(data.metrics.totalRevenue,100);assert.equal(data.metrics.totalOrders,10);
  assert(JSON.stringify(h.filters).includes('lte'));
});
test('top products use delivered revenue and group renamed products by product ID', async () => {
  const h = harness({ rows: [[], [], [], [], [{ productId: id, productName: 'Yeni ad', totalSold: '4', totalRevenue: '12.50' }]] });
  const dashboard = h.load('@/app/api/admin/analytics/dashboard/route');
  const response = await dashboard.GET(request('https://test/api/admin/analytics/dashboard?period=7d'));
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).topProducts, [{ productId: id, productName: 'Yeni ad', totalSold: 4, totalRevenue: 12.5 }]);
  assert.deepEqual(h.groups[0], [{ table: 'orderItems', column: 'productId' }]);
  assert.match(JSON.stringify(h.filters[4]), /DELIVERED/);
});
test('invalid periods fail before analytics database access', async () => {
  const h=harness();const response=await h.load('@/app/api/admin/analytics/dashboard/route').GET(request('https://test/api/admin/analytics/dashboard?period=invalid'));
  assert.equal(response.status,400);assert.equal(h.selects.length,0);
});
test('bad admin settings and read-only roles never write partial updates', async () => {
  const h=harness();const route=h.load('@/app/api/admin/settings/route');
  assert.equal((await route.POST(request('https://test/api/admin/settings',{siteTitle:'Valid',shippingFee:-10},'POST'))).status,400);assert.equal(h.writes.length,0);
  const reader=harness({allowWrite:false});assert.equal((await reader.load('@/app/api/admin/settings/route').POST(request('https://test/api/admin/settings',{siteTitle:'Valid'},'POST'))).status,403);assert.equal(reader.writes.length,0);
});
test('revoke sessions verifies the current password and increments the token version', async () => {
  const good=harness({rows:[[{passwordHash:'hash:Correct123'}]]});const route=good.load('@/app/api/account/security/route');
  const response=await route.DELETE(request('https://test/api/account/security',{currentPassword:'Correct123'},'DELETE'));assert.equal(response.status,200);assert.equal(good.writes.length,1);assert(good.writes[0].values.tokenVersion.text.includes('+ 1'));assert.equal((await response.json()).requiresLogin,true);
  const bad=harness({rows:[[{passwordHash:'hash:Correct123'}]]});assert.equal((await bad.load('@/app/api/account/security/route').DELETE(request('https://test/api/account/security',{currentPassword:'Wrong'},'DELETE'))).status,400);assert.equal(bad.writes.length,0);
});
test('all legacy account routes now reject revoked sessions before reading data',async()=>{
 for(const file of ['addresses','addresses/[id]','loyalty','wishlist','social']){const h=harness({authenticated:false});const route=h.load(`@/app/api/account/${file}/route`);const response=await route.GET(request(`https://test/api/account/${file}`),{params:Promise.resolve({id})});assert.equal(response.status,401,file);assert.equal(h.selects.length,0,file);}
});
test('presence accepts canonical public paths and rejects private or malformed input',()=>{
 const {validActivityPath}=loader()('@/lib/activity/contracts');
 assert.equal(validActivityPath('/baskets/morning'),'/baskets/morning');
 for(const value of ['/admin','/account','/baskets/a?test=1','/products/%zz','//evil.test'])assert.equal(validActivityPath(value),null);
});
