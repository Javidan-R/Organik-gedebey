// Executes actual TypeScript security modules with isolated services. No real DB or media writes.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function loader(mocks = {}, env = {}) {
  const cache = new Map();
  function load(spec) {
    if (Object.hasOwn(mocks, spec)) return mocks[spec];
    if (!spec.startsWith('@/')) return require(spec);
    const filename = path.resolve('src', spec.slice(2) + '.ts');
    if (cache.has(filename)) return cache.get(filename).exports;
    const loadedModule = { exports: {} }; cache.set(filename, loadedModule);
    const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const local = name => name.startsWith('.') ? load('@/' + path.relative(path.resolve('src'), path.resolve(path.dirname(filename), name)).replaceAll(path.sep, '/')) : load(name);
    vm.runInNewContext(`(function(require,module,exports){${code}\n})`, { Response, Request, Headers, URL, URLSearchParams, FormData, File, Blob, Buffer, TextEncoder, console, setTimeout, clearTimeout, setInterval, clearInterval, process: { on() {}, env: { NODE_ENV: 'test', ...env } } }, { filename })(local, loadedModule, loadedModule.exports);
    return loadedModule.exports;
  }
  return load;
}
class AuthError extends Error { constructor(message, status = 401) { super(message); this.status = status; } }
const id = '11111111-1111-4111-8111-111111111111';
const req = (method = 'POST', origin = 'https://shop.test') => ({ url: 'https://shop.test/api/admin/test', method, headers: new Headers(origin ? { origin } : {}), cookies: { get: name => name === 'admin' ? { value: 'signed' } : undefined } });

test('browser writes reject foreign and opaque origins and accept configured canonical origins', () => {
  const { isTrustedMutationOrigin: trusted } = loader({}, { NEXTAUTH_URL: 'https://canonical.test' })('@/lib/auth/request-origin');
  assert.equal(trusted(req()), true);
  assert.equal(trusted(req('PATCH', 'https://canonical.test')), true);
  for (const origin of ['https://evil.test', 'null', 'https://shop.test.evil.test', 'https://shop.test/']) assert.equal(trusted(req('POST', origin)), false);
  assert.equal(trusted(req('GET', 'https://evil.test')), true);
  const crossSite = req('POST', ''); crossSite.headers.set('sec-fetch-site', 'cross-site');
  assert.equal(trusted(crossSite), false);
});

test('development loopback aliases keep the port and protocol and stay disabled in production', () => {
  const request = origin => ({ url: 'http://localhost:3017/api/test', method: 'POST', headers: new Headers({ origin }) });
  const dev = loader({}, { NODE_ENV: 'development' })('@/lib/auth/request-origin').isTrustedMutationOrigin;
  for (const origin of ['http://127.0.0.1:3017', 'http://[::1]:3017']) assert.equal(dev(request(origin)), true);
  for (const origin of ['http://127.0.0.1:3000', 'https://127.0.0.1:3017', 'http://localhost.evil.test:3017']) assert.equal(dev(request(origin)), false);
  const crossSite = request('http://127.0.0.1:3017'); crossSite.headers.set('sec-fetch-site', 'cross-site');
  assert.equal(dev(crossSite), false);
  const production = loader({}, { NODE_ENV: 'production' })('@/lib/auth/request-origin').isTrustedMutationOrigin;
  assert.equal(production(request('http://127.0.0.1:3017')), false);
  assert.equal(production(request('http://localhost:3017')), true);
});

test('mutation authorization rejects a newly blocked user even after a cached read', async () => {
  let row = { id, role: 'ADMIN', email: 'admin@shop.test', firstName: 'Admin', isActive: true, isBlocked: false, tokenVersion: 1 };
  let databaseFailed = false;
  const load = loader({
    'next/server': {}, '@/lib/logger': { logger: { error() {} } }, '@/lib/auth/server': { AuthError },
    '@/lib/auth/jwt': { COOKIE_ADMIN: 'admin', COOKIE_CUSTOMER: 'customer', verifyAdminToken: async () => ({ sub: id, tokenVersion: 1 }), verifyCustomerToken: async () => null },
    '@/lib/db': { db: { select: () => ({ from: () => ({ where: () => ({ limit: async () => { if (databaseFailed) throw new Error('offline'); return [row]; } }) }) }) } },
    '@/lib/db/schema': { users: {} }, 'drizzle-orm': { eq() {} },
  });
  const auth = load('@/lib/auth');
  assert.equal((await auth.requireAdminAuth(req('GET'))).user.id, id);
  row = { ...row, isBlocked: true };
  await assert.rejects(auth.requireAdminAuth(req('PATCH')), error => error.status === 401);
  await assert.rejects(auth.requireAdminAuth(req('POST', 'https://evil.test')), error => error.status === 403);
  auth.invalidateUserCache(id); databaseFailed = true;
  await assert.rejects(auth.requireAdminAuth(req('GET')), error => error.status === 503);
});

test('JWT verification rejects malformed claims, missing expiry and customer role confusion', async () => {
  let claims = { sub: id, email: 'a@shop.test', name: 'A', role: 'CUSTOMER', type: 'customer', iat: 1, exp: 9999999999, tokenVersion: 1 };
  const load = loader({ jose: { jwtVerify: async (_, __, options) => { assert.equal(options.algorithms[0], 'HS256'); return { payload: claims }; } } }, { NEXTAUTH_SECRET: 'a'.repeat(32) });
  const jwt = load('@/lib/auth/jwt');
  assert.ok(await jwt.verifyCustomerToken('signed'));
  const valid = { ...claims };
  for (const change of [{ sub: 'fake' }, { role: 'SUPERADMIN' }, { exp: undefined }, { type: 'reset' }, { tokenVersion: -1 }, { tokenVersion: 1.5 }]) {
    claims = { ...valid, ...change };
    assert.equal(await jwt.verifyCustomerToken('signed'), null);
  }
});

test('limiter expires on the exact boundary and rejects invalid configuration', () => {
  const { checkRateLimit } = loader()('@/lib/rate-limit');
  assert.equal(checkRateLimit('security-test', id, 1, 60_000).allowed, true);
  assert.equal(checkRateLimit('security-test', id, 1, 60_000).allowed, false);
  assert.throws(() => checkRateLimit('bad', id, 0, 10));
  assert.throws(() => checkRateLimit('bad', id, 1, Infinity));
});

test('anonymous media upload and deletion fail before parsing bodies or loading providers', async () => {
  const route = loader({
    'next/server': { NextResponse: { json: Response.json } },
    '@/lib/auth': { AuthError, requireAdminAuth: async () => { throw new AuthError('Login required'); } },
    '@/lib/logger': { logger: { error() {} } },
  })('@/app/api/upload/route');
  assert.equal((await route.POST(req())).status, 401);
  assert.equal((await route.DELETE(req())).status, 401);
});

test('media rejects disguised scripts and invalid folders before provider upload', async () => {
  const route = loader({
    'next/server': { NextResponse: { json: Response.json } },
    '@/lib/auth': { AuthError, requireAdminAuth: async () => ({ user: { id } }) },
    '@/lib/logger': { logger: { error() {} } },
  })('@/app/api/upload/route');
  for (const [content, folder] of [['<script>alert(1)</script>', 'yaylaq'], ['valid', '../another-site']]) {
    const data = new FormData(); data.set('file', new File([content], 'image.png', { type: 'image/png' })); data.set('folder', folder);
    const request = new Request('https://shop.test/api/upload', { method: 'POST', body: data });
    assert.equal((await route.POST(request)).status, 400);
  }
  const { matchesMediaSignature } = loader()('@/lib/security/media-validation');
  assert.equal(matchesMediaSignature('image/png', Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])), true);
  assert.equal(matchesMediaSignature('image/svg+xml', Buffer.from('<svg/>')), false);
});

test('admin login never accepts an environment password in place of the stored hash', async () => {
  const row = { id, role: 'ADMIN', email: 'admin@shop.test', passwordHash: 'stored:RealPassword123', isActive: true, isBlocked: false, tokenVersion: 3 };
  let signed = 0;
  const load = loader({
    'next/server': { NextResponse: { json(body, init) { const response = Response.json(body, init); response.cookies = { set() {}, delete() {} }; return response; } } },
    '@/lib/db': { db: { select: () => ({ from: () => ({ where: () => ({ limit: async () => [row] }) }) }), update: () => ({ set: () => ({ where: () => Promise.resolve() }) }) } },
    '@/lib/db/schema': { users: {} }, 'drizzle-orm': { eq() {} },
    'bcryptjs': { compare: async (password, hash) => hash === `stored:${password}` },
    '@/lib/auth/jwt': { COOKIE_ADMIN: 'admin', signAdminToken: async () => { signed++; return 'signed'; } },
    '@/lib/auth/server': { adminCookieOptions: {} }, '@/lib/audit': { logAudit: async () => {} },
    '@/lib/logger': { logger: { warn() {}, error() {} } },
  }, { DEV_ADMIN_EMAIL: row.email, DEV_ADMIN_PASSWORD: 'EnvironmentPassword123' });
  const route = load('@/app/api/admin/login/route');
  const login = password => route.POST(new Request('https://shop.test/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://shop.test' }, body: JSON.stringify({ email: row.email, password }) }));
  assert.equal((await login('EnvironmentPassword123')).status, 401);
  const response = await login('RealPassword123');
  assert.equal(response.status, 200); assert.equal(signed, 1);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
});


test('Twilio webhook rejects missing or altered signatures before database writes', async () => {
  const { getExpectedTwilioSignature } = require('twilio/lib/webhooks/webhooks');
  const token = 'unit-test-twilio-token';
  const url = 'https://shop.test/api/whatsapp/webhook';
  const values = { From: 'whatsapp:+994501234567', Body: 'salam', MessageSid: 'SM' + 'a'.repeat(32) };
  const signature = getExpectedTwilioSignature(token, url, values);
  let reads = 0;
  const route = loader({
    'next/server': {}, '@/lib/db': { db: { select: () => { reads++; return { from: () => ({ where: () => ({ limit: async () => [{ id: 'already-handled' }] }) }) }; } } },
    '@/lib/db/schema': { whatsappMessages: {} }, 'drizzle-orm': { eq() {} },
    '@/lib/logger': { logger: { error() {} } }, '@/lib/whatsapp': { sendWhatsAppMessage() { throw new Error('Must not send'); } },
  }, { TWILIO_AUTH_TOKEN: token })('@/app/api/whatsapp/webhook/route');
  const request = (sig, changed = {}) => new Request(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', ...(sig ? { 'x-twilio-signature': sig } : {}) }, body: new URLSearchParams({ ...values, ...changed }) });
  assert.equal((await route.POST(request())).status, 403);
  assert.equal((await route.POST(request(signature, { Body: 'altered' }))).status, 403);
  assert.equal(reads, 0);
  assert.equal((await route.POST(request(signature))).status, 200);
  assert.equal(reads, 1);
});


test('logger redacts nested credentials, database URLs and circular context', () => {
  const { sanitizeLogContext } = loader()('@/lib/logger');
  const context = { password: 'private-password', nested: { authorization: 'Bearer abc', databaseUrl: 'postgres://name:pass@db.example/db', message: 'postgres://name:pass@db.example/db' } };
  context.self = context;
  const output = JSON.stringify(sanitizeLogContext(context));
  assert.equal(output.includes('private-password'), false);
  assert.equal(output.includes('Bearer abc'), false);
  assert.equal(output.includes('name:pass'), false);
  assert.ok(output.includes('[Circular]'));
});

test('parallel limiter requests consume one shared window and store outages fail closed', async () => {
  const local = loader({ '@/lib/config/envValidation': { getEnv: () => ({ NODE_ENV: 'test' }) }, '@/lib/logger': { logger: { error() {} } }, '@upstash/redis': { Redis: class {} } })('@/lib/security/advancedRateLimit');
  const limiter = new local.RateLimiter({ windowMs: 60_000, maxRequests: 3 }, 'parallel');
  const results = await Promise.all(Array.from({ length: 12 }, () => limiter.check('one-ip')));
  assert.equal(results.filter(result => result.success).length, 3);
  await limiter.destroy();
  const remote = loader({ '@/lib/config/envValidation': { getEnv: () => ({ NODE_ENV: 'production', UPSTASH_REDIS_REST_URL: 'https://redis.example', UPSTASH_REDIS_REST_TOKEN: 'test' }) }, '@/lib/logger': { logger: { error() {} } }, '@upstash/redis': { Redis: class { async eval() { throw new Error('offline'); } } } })('@/lib/security/advancedRateLimit');
  const unavailable = new remote.RateLimiter({ windowMs: 60_000, maxRequests: 3 });
  assert.equal((await unavailable.check('one-ip')).success, false);
});

test('legacy server helper cannot issue caller-supplied admin sessions', async () => {
  const helper = loader({ 'server-only': {}, '@/lib/auth': { getServerSession: async () => null } })('@/lib/auth.server');
  assert.equal(helper.setAdminSession, undefined);
  assert.equal(await helper.isAdminServer(), false);
});
