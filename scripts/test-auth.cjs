// In-memory integration tests of the real auth modules; no DB or email is contacted.
// TEST_MODULES=/tmp/yaylaq-commerce-check/node_modules node --test scripts/test-auth.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const dependencies = process.env.TEST_MODULES ? createRequire(path.join(process.env.TEST_MODULES, '../package.json')) : require;
const ts = dependencies('typescript');

function loader(mocks = {}, globals = {}) {
  const cache = new Map();
  const load = spec => {
    if (Object.hasOwn(mocks, spec)) return mocks[spec];
    if (!spec.startsWith('@/') && !spec.startsWith('.')) return dependencies(spec);
    const filename = spec.startsWith('@/') ? path.resolve('src', spec.slice(2) + '.ts') : path.resolve(spec);
    if (cache.has(filename)) return cache.get(filename).exports;
    const loadedModule = { exports: {} }; cache.set(filename, loadedModule);
    const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      fileName: filename, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    }).outputText;
    const local = name => name.startsWith('.') ? load(path.resolve(path.dirname(filename), name + '.ts')) : load(name);
    const run = vm.runInNewContext(`(function(require,module,exports){${source}\n})`, {
      Response, Request, Headers, FormData, Blob, TextEncoder, URL, setTimeout, clearTimeout, console,
      process: { env: { NODE_ENV: 'test' } }, ...globals,
    }, { filename });
    run(local, loadedModule, loadedModule.exports);
    return loadedModule.exports;
  };
  return load;
}
class AuthError extends Error { constructor(message, status = 401) { super(message); this.status = status; } }
const id = '11111111-1111-4111-8111-111111111111';
function harness({ existing = null, payload = null, duplicate = false } = {}) {
  const accounts = existing ? [existing] : [];
  let claimedVersion;
  const deferred = [];
  const emails = [];
  const table = new Proxy({}, { get: (_, key) => key });
  const db = {
    select: () => ({ from: () => ({ where: condition => ({ limit: async () => accounts.filter(condition).map(account => ({ ...account })) }) }) }),
    insert: () => ({ values: values => ({ returning: async () => {
      if (duplicate) throw { cause: { code: '23505' } };
      const account = { ...values, id, tokenVersion: 0 }; accounts.push(account); return [account];
    } }) }),
    update: () => ({ set: values => ({ where: condition => {
      const apply = () => accounts.filter(condition).map(account => Object.assign(account, { ...values, ...(values.tokenVersion === 'increment' ? { tokenVersion: account.tokenVersion + 1 } : {}) }));
      return { then: (ok, fail) => Promise.resolve().then(apply).then(ok, fail), returning: async () => apply() };
    } }) }),
  };
  const json = (body, init) => { const response = Response.json(body, init); response.cookies = { set() {}, delete() {} }; return response; };
  const load = loader({
    'next/server': { NextResponse: { json }, after: callback => deferred.push(callback) },
    '@/lib/db': { db }, '@/lib/db/schema': { users: table, addresses: table },
    'drizzle-orm': { sql: () => 'increment', desc: value => value, eq: (column, value) => row => row[column] === value, and: (...conditions) => row => conditions.every(c => c(row)) },
    'bcryptjs': { compare: async (password, hash) => hash === `hash:${password}`, hash: async password => `hash:${password}` },
    '@/lib/auth/jwt': { getSecret() {}, COOKIE_CUSTOMER: 'session', signCustomerToken: async user => { claimedVersion = user.tokenVersion; return 'signed'; }, verifyCustomerToken: async () => payload },
    '@/lib/auth/server': { customerCookieOptions: {}, AuthError },
    '@/lib/rate-limit': { checkRateLimit: () => ({ allowed: true }), getClientIp: () => 'test', rateLimitResponse: () => ({}) },
    '@/lib/auth/password-reset': { createPasswordResetToken: async () => 'recovery-token', readPasswordResetToken: async token => token === 'reset-link' ? { userId: id, tokenVersion: 2 } : null },
    '@/lib/auth': {
      AuthError, invalidateUserCache() {},
      requireAuth: async () => ({ user: { id, type: 'customer', tokenVersion: 2 } }),
    },
    '@/lib/email': { sendEmail: async message => { emails.push(message); return { id: 'email' }; } },
    '@/lib/audit': { logAudit: async () => {} },
    '@sentry/nextjs': { logger: { info() {}, warn() {}, error() {} } },
    '@/lib/logger': { logger: { info() {}, warn() {}, error() {} } },
  });
  return { load, accounts, deferred, emails, version: () => claimedVersion };
}
const account = overrides => ({ id, email: 'ada@example.com', firstName: 'Ada', lastName: 'Aliyeva', passwordHash: 'hash:GoodPass123', role: 'CUSTOMER', isActive: true, isBlocked: false, tokenVersion: 2, ...overrides });
const request = data => new Request('https://example.com/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });

test('shared signup contract normalizes names, email and optional phone', () => {
  const { signupSchema } = loader()('@/lib/auth/schemas');
  const parsed = signupSchema.parse({ firstName: '  Ada ', lastName: ' Aliyeva ', email: ' ADA@EXAMPLE.COM ', phone: '+994 (50) 123-45-67', password: 'GoodPass123' });
  assert.equal(parsed.firstName, 'Ada'); assert.equal(parsed.email, 'ada@example.com'); assert.equal(parsed.phone, '+994501234567');
  assert.equal(signupSchema.parse({ ...parsed, phone: '' }).phone, undefined);
  assert.equal(signupSchema.safeParse({ ...parsed, password: 'A1' + 'ə'.repeat(36) }).success, false);
});

test('redirects reject external addresses, backslashes and admin escape routes', () => {
  const { safeReturnPath } = loader()('@/lib/auth/contracts');
  for (const value of ['https://evil.test', '//evil.test', '/\\evil.test', '/%5cevil.test', '/%2f%2fevil.test', '/login', '/api/orders']) assert.equal(safeReturnPath(value), '/account');
  assert.equal(safeReturnPath('/orders?filter=active'), '/orders?filter=active');
  for (const value of ['/adminish', '/admin/../../account', '/admin/login?next=/admin']) assert.equal(safeReturnPath(value, '/admin/dashboard', true), '/admin/dashboard');
});

test('signup returns the same complete session shape as login and handles duplicate races', async () => {
  const data = { firstName: 'Ada', lastName: 'Aliyeva', email: 'ADA@EXAMPLE.COM', password: 'GoodPass123', phone: '' };
  const h = harness();
  const response = await h.load('@/app/api/auth/signup/route').POST(request(data));
  assert.equal(response.status, 200);
  const { user } = await response.json();
  assert.equal(user.firstName, 'Ada'); assert.equal(user.type, 'customer'); assert.equal(user.role, 'CUSTOMER'); assert.equal(h.version(), 0);
  assert.equal('passwordHash' in user, false); assert.equal('tokenVersion' in user, false);
  const raced = harness({ duplicate: true });
  assert.equal((await raced.load('@/app/api/auth/signup/route').POST(request(data))).status, 409);
});

test('invalid signup returns actionable field errors before database work', async () => {
  const h = harness();
  const response = await h.load('@/app/api/auth/signup/route').POST(request({ name: 'Old contract', email: 'wrong', password: '123' }));
  assert.equal(response.status, 400);
  const body = await response.json(); assert.ok(body.fields.firstName); assert.ok(body.fields.password); assert.equal(h.accounts.length, 0);
});

test('customer login rejects blocked accounts and admin identities', async () => {
  for (const changes of [{ isBlocked: true }, { isActive: false }, { role: 'ADMIN' }]) {
    const h = harness({ existing: account(changes) });
    const response = await h.load('@/app/api/auth/login/route').POST(request({ email: 'ada@example.com', password: 'GoodPass123' }));
    assert.equal(response.status, 401);
  }
  const h = harness({ existing: account() });
  const response = await h.load('@/app/api/auth/login/route').POST(request({ email: ' ADA@EXAMPLE.COM ', password: 'GoodPass123' }));
  assert.equal(response.status, 200); assert.equal(h.version(), 2); assert.equal((await response.json()).user.lastName, 'Aliyeva');
});

test('optional customer session returns a private guest response without a cookie', async () => {
  const { GET } = harness().load('@/app/api/auth/me/customer/route');
  for (const optional of [false, true]) {
    const nextUrl = new URL(optional ? 'http://localhost/?optional=1' : 'http://localhost/');
    const response = await GET({ nextUrl, cookies: { get: () => undefined } });
    assert.equal(response.status, optional ? 200 : 401);
    if (optional) {
      assert.deepEqual(await response.json(), { user: null });
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
    }
  }
});

test('/me rejects blocked users and revoked token versions before loading addresses', async () => {
  for (const [changes, version] of [[{ isBlocked: true }, 2], [{ isActive: false }, 2], [{}, 1]]) {
    const h = harness({ existing: account(changes), payload: { sub: id, tokenVersion: version } });
    const response = await h.load('@/app/api/auth/me/customer/route').GET({ cookies: { get: () => ({ value: 'signed' }) } });
    assert.equal(response.status, 401);
  }
});

test('forgot password returns a uniform response before sending mail', async () => {
  const existing = harness({ existing: account() });
  const missing = harness();
  const form = { email: 'ADA@EXAMPLE.COM' };
  const known = await existing.load('@/app/api/auth/forgot-password/route').POST(request(form));
  const unknown = await missing.load('@/app/api/auth/forgot-password/route').POST(request(form));
  assert.equal(known.status, 200);
  assert.deepEqual(await known.json(), await unknown.json());
  assert.equal(existing.emails.length, 0);
  assert.equal(existing.deferred.length, 1);
  await Promise.all([existing.deferred[0](), missing.deferred[0]()]);
  assert.equal(existing.emails.length, 1);
  assert.equal(missing.emails.length, 0);
});

test('concurrent password changes can only advance the same session once', async () => {
  const h = harness({ existing: account() });
  const route = h.load('@/app/api/auth/change-password/route');
  const responses = await Promise.all([
    route.POST(request({ currentPassword: 'GoodPass123', newPassword: 'Different!Pasture123' })),
    route.POST(request({ currentPassword: 'GoodPass123', newPassword: 'Another!Pasture456' })),
  ]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
  assert.equal(h.accounts[0].tokenVersion, 3);
});

test('logout rejects requests from a different browser origin', async () => {
  const { POST } = harness().load('@/app/api/auth/logout/route');
  const external = new Request('https://example.com/api/auth/logout', { method: 'POST', headers: { Origin: 'https://other.invalid' } });
  assert.equal((await POST(external)).status, 403);
  assert.equal((await POST(request({}))).status, 200);
});

test('a server session loads when browser storage is unavailable', async () => {
  const load = loader({}, {
    localStorage: { removeItem() { throw new Error('Storage disabled'); } },
    fetch: async () => Response.json({ user: { id } }),
  });
  const { useAuthStore } = load('@/lib/auth-store');
  await useAuthStore.getState().fetchMe();
  assert.equal(useAuthStore.getState().user.id, id);
  assert.equal(useAuthStore.getState()._hasHydrated, true);
  assert.equal(useAuthStore.getState()._sessionChecked, true);
});

test('late /me cannot overwrite a newer successful login', async () => {
  let release;
  const storage = { getItem: () => null, setItem() {}, removeItem() {} };
  const load = loader({}, { localStorage: storage, fetch: async url => new URL(url, 'http://localhost').pathname === '/api/auth/me/customer'
    ? new Promise(resolve => { release = resolve; })
    : Response.json({ user: { id: 'new-user', email: 'new@example.com', name: 'New User', role: 'CUSTOMER', type: 'customer' } }),
  });
  const { useAuthStore } = load('@/lib/auth-store');
  const first = useAuthStore.getState().fetchMe();
  const second = useAuthStore.getState().fetchMe();
  assert.equal(first, second);
  await useAuthStore.getState().login('new@example.com', 'GoodPass123');
  release(Response.json({ user: { id: 'old-user' } }));
  await first;
  assert.equal(useAuthStore.getState().user.id, 'new-user');
  assert.equal(useAuthStore.getState().loading, false);
});

test('public formatter removes internal accounting while preserving canonical variant prices', () => {
  const { formatPublicProduct, formatProductWithRelations } = loader()('@/lib/utils/productFormatter');
  const row = { id, name: 'Bal', basePrice: '20.00', costPrice: '9.00', supplier: 'private-supplier', variants: [{ id: 'v1', basePrice: '18.50', costPrice: '8', arrivalCost: '1', sku: 'internal', stock: 3, isDefault: true }] };
  const publicProduct = formatPublicProduct({
    ...row, tags: ['NewArrival', { tag: 'mustTry' }, null],
    variants: [...row.variants, null], reviews: [null],
  });
  assert.equal(publicProduct.variants.length, 1);
  assert.equal(publicProduct.statusTags.join(','), 'newArrival,mustTry');
  assert.equal(publicProduct.price, 18.5); assert.equal(publicProduct.stock, 3);
  assert.equal('costPrice' in publicProduct, false); assert.equal('supplier' in publicProduct, false);
  assert.equal('costPrice' in publicProduct.variants[0], false); assert.equal('sku' in publicProduct.variants[0], false);
  assert.equal(formatProductWithRelations(row).costPrice, 8);
  assert.equal(row.variants[0].costPrice, '8');
});


test('password reset rejects session tokens and consumes the version atomically', async () => {
  const h = harness({ existing: account() });
  const { POST } = h.load('@/app/api/auth/reset-password/route');
  assert.equal((await POST(request({ token: 'regular-session-token', password: 'NewPass456' }))).status, 401);
  const changed = await POST(request({ token: 'reset-link', password: 'NewPass456' }));
  assert.equal(changed.status, 200); assert.equal(h.accounts[0].tokenVersion, 3);
  assert.equal(h.accounts[0].passwordHash, 'hash:NewPass456');
  const replay = await POST(request({ token: 'reset-link', password: 'OtherPass789' }));
  assert.equal(replay.status, 404); assert.equal(h.accounts[0].passwordHash, 'hash:NewPass456');
});

test('storage functional updates compose immediately even before React rerenders', () => {
  let saved;
  const load = loader({
    react: {
      useState: initial => [initial(), () => {}],
      useMemo: calculate => calculate(),
      useCallback: callback => callback,
      useSyncExternalStore: (_subscribe, snapshot) => snapshot(),
    },
  }, {
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    window: {
      localStorage: { getItem: () => saved ?? null, setItem: (_key, value) => { saved = value; } },
      dispatchEvent() {},
    },
  });
  const { useLocalStorage } = load('@/hooks/useLocalStorage');
  const [, update] = useLocalStorage('wishlist', []);
  update(previous => [...previous, 'one']);
  update(previous => [...previous, 'two']);
  assert.equal(saved, '["one","two"]');
});

test('admin password form and server policy agree on the special-character requirement', () => {
  const load = loader();
  const { adminPasswordSchema, adminPasswordRequirements } = load('@/lib/auth/schemas');
  const { checkPasswordStrength } = load('@/lib/security/passwordSecurity');
  assert.equal(adminPasswordSchema.safeParse('FieldMeadow2026').success, false);
  assert.equal(checkPasswordStrength('FieldMeadow2026').valid, false);
  const value = 'Field!Meadow2026';
  assert.equal(adminPasswordSchema.safeParse(value).success, true);
  assert.equal(adminPasswordRequirements.every(rule => rule.test(value)), true);
  assert.equal(checkPasswordStrength(value).valid, true);
});

test('admin password validation rejects UTF-8 truncation and server still checks personal information', () => {
  const load = loader();
  const { adminPasswordSchema } = load('@/lib/auth/schemas');
  const { checkPasswordStrength } = load('@/lib/security/passwordSecurity');
  assert.equal(adminPasswordSchema.safeParse('A1!' + 'ü'.repeat(35)).success, false);
  assert.equal(checkPasswordStrength('Field!Aysel2026', { firstName: 'Aysel' }).valid, false);
});

test('admin recovery cannot downgrade password policy or use account names', async () => {
  const h = harness({ existing: account({ role: 'ADMIN' }) });
  const { POST } = h.load('@/app/api/auth/reset-password/route');
  assert.equal((await POST(request({ token: 'reset-link', password: 'NewPass456' }))).status, 400);
  assert.equal((await POST(request({ token: 'reset-link', password: 'Ada!Meadow2026' }))).status, 400);
  assert.equal(h.accounts[0].tokenVersion, 2);
  const result = await POST(request({ token: 'reset-link', password: 'Field!Meadow2026' }));
  assert.equal(result.status, 200); assert.equal(h.accounts[0].tokenVersion, 3);
});
