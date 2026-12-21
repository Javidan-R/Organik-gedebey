// Run with Node 24+: node --test scripts/test-refactor.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
import { createHmac, timingSafeEqual, randomBytes, webcrypto } from 'node:crypto';

function load(file, names, globals = {}) {
  const source = stripTypeScriptTypes(readFileSync(file, 'utf8')
    .replace(/import \{ storefrontSettingsChangedKey \} from '[^']+';/, "const storefrontSettingsChangedKey = 'yaylaq:storefront-settings-changed';")
    .replace(/import \{ announceCatalogChange \} from '[^']+';/, 'const announceCatalogChange = () => {};')
    .replace(/import \{ AuthError \} from '[^']+';?/, 'class AuthError extends Error {}')
    .replace(/import \{ COOKIE_ADMIN \} from '[^']+';/, "const COOKIE_ADMIN = 'admin';")
    .replace(/import \{ cookies \} from 'next\/headers';?/, '')
    .replace(/import \{ createHmac, timingSafeEqual, randomBytes \} from 'crypto';?/, ''), { mode: 'transform' })
    .replace(/export /g, '');
  return vm.runInNewContext(`(function(){${source}; return {${names.join(',')}};})()`, {
    FormData, Blob, Response, setTimeout, clearTimeout, ...globals,
  });
}

test('groupBy keeps row order and repeated keys without prototype collisions', () => {
  const { groupBy } = load('src/lib/utils/groupBy.ts', ['groupBy']);
  const rows = [{ id: '__proto__', n: 1 }, { id: 'b', n: 2 }, { id: '__proto__', n: 3 }];
  const result = groupBy(rows, row => row.id);
  assert.equal(result.size, 2);
  assert.equal(result.get('__proto__')[0], rows[0]);
  assert.equal(result.get('__proto__')[1], rows[2]);
  assert.equal(groupBy([], row => row).size, 0);
});

test('CSV protects formulas and escapes commas, quotes and newlines', () => {
  const { csvCell } = load('src/lib/utils/download.ts', ['csvCell']);
  assert.equal(csvCell('a,"b"\nc'), '"a,""b""\nc"');
  assert.equal(csvCell('=SUM(A1)'), '"\'=SUM(A1)"');
  assert.equal(csvCell(null), '""');
  assert.equal(csvCell(42), '"42"');
});

test('admin writes share token fetch, preserve string bodies and send CSRF header', async () => {
  const requests = [];
  const api = load('src/lib/fetch-admin.ts', ['adminFetch'], {
    document: { cookie: '' },
    fetch: async (url, options) => {
      requests.push({ url, ...options });
      if (url.endsWith('/csrf')) return Response.json({ token: 'signed-token' });
      return new Response(null, { status: 204 });
    },
  });
  const results = await Promise.all([1, 2].map(() => api.adminFetch('/api/admin/test', { method: 'post', body: '{"a":1}' })));
  assert.equal(requests.filter(r => r.url.endsWith('/csrf')).length, 1);
  for (const request of requests.filter(r => !r.url.endsWith('/csrf'))) {
    assert.equal(request.headers['x-csrf-token'], 'signed-token');
    assert.equal(request.body, '{"a":1}');
    assert.equal(request.method, 'POST');
  }
  assert.equal(results[0], undefined);
});

test('HTTP errors retain status so client errors do not trigger query retries', async () => {
  const api = load('src/lib/fetch-admin.ts', ['adminFetch'], {
    document: { cookie: '' }, fetch: async () => Response.json({ error: 'İcazə yoxdur' }, { status: 403 }),
  });
  await assert.rejects(api.adminFetch('/api/admin/test'), error => error.status === 403 && error.message === 'İcazə yoxdur');
});

test('performance cache evicts old entries and ignores expired writes', () => {
  const { cache } = load('src/lib/performance/cache.ts', ['cache']);
  for (let index = 0; index <= 1000; index++) cache.set(String(index), index, { ttl: 60_000 });
  assert.equal(cache.getStats().size, 1000);
  assert.equal(cache.get('0'), null);
  assert.equal(cache.get('1000'), 1000);
  cache.set('1000', 'expired', { ttl: 0 });
  assert.equal(cache.has('1000'), false);
  cache.clear();
});

test('an older cleared request cannot release the deduplication slot of a newer request', async () => {
  const { deduplicator } = load('src/lib/performance/cache.ts', ['deduplicator']);
  let finishOld;
  let finishNew;
  const old = deduplicator.execute('sample', () => new Promise(resolve => { finishOld = resolve; }));
  await Promise.resolve();
  deduplicator.clear();
  const current = deduplicator.execute('sample', () => new Promise(resolve => { finishNew = resolve; }));
  await Promise.resolve();
  finishOld('old');
  await old;
  const follower = deduplicator.execute('sample', async () => 'unexpected extra request');
  finishNew('current');
  assert.equal(await current, 'current');
  assert.equal(await follower, 'current');
});

test('category sorting only changes sibling positions and ignores cross-branch drops', () => {
  const { reorderCategorySiblings } = load('src/lib/commerce/category-order.ts', ['reorderCategorySiblings']);
  const rows = [
    { id: 'first', parentId: null, displayOrder: 0 },
    { id: 'child', parentId: 'first', displayOrder: 0 },
    { id: 'second', parentId: null, displayOrder: 1 },
  ];
  assert.deepEqual(Array.from(reorderCategorySiblings(rows, 'first', 'second'), item => item.id), ['second', 'first']);
  assert.equal(reorderCategorySiblings(rows, 'child', 'second').length, 0);
  assert.equal(rows[1].parentId, 'first');
});

test('pagination computes a short window and keeps a valid page after the total shrinks', () => {
  const { paginationWindow } = load('src/lib/utils/pagination.ts', ['paginationWindow']);
  const large = paginationWindow(1_000_000, 10, 5_000);
  assert.deepEqual(Array.from(large.pages), [1, '...', 4998, 4999, 5000, 5001, 5002, '...', 100_000]);
  const small = paginationWindow(12, 10, 5_000);
  assert.equal(small.safePage, 2);
  assert.equal(small.offset, 10);
  assert.equal(paginationWindow(0, 0, -1).safePage, 1);
});

test('catalog publishes available products before a later page fails', async () => {
  const { collectCatalogPages } = load('src/lib/data/catalog-client.ts', ['collectCatalogPages']);
  const previews = [];
  const first = { products: [{ id: 'p1' }], categories: ['fruit'], pagination: { page: 1, hasMore: true } };
  await assert.rejects(collectCatalogPages(async page => {
    if (page === 1) return first;
    throw new Error('Connection lost');
  }, true, preview => previews.push(preview)), /Connection lost/);
  assert.equal(previews.length, 1);
  assert.equal(previews[0].products[0].id, 'p1');
  assert.equal(previews[0].pagination.hasMore, true);
});

test('catalog caps concurrent page requests and rejects data with mismatched pagination', async () => {
  const { collectCatalogPages } = load('src/lib/data/catalog-client.ts', ['collectCatalogPages']);
  let active = 0, peak = 0;
  const previews = [];
  const responseFor = page => ({
    products: [{ id: `product-${page}` }],
    categories: [],
    pagination: { page, hasMore: page < 11, totalPages: 11 },
  });
  const result = await collectCatalogPages(async page => {
    active++; peak = Math.max(peak, active);
    await Promise.resolve();
    active--;
    return responseFor(page);
  }, true, preview => previews.push(preview.products.length));
  assert.equal(peak, 4);
  assert.equal(result.products.length, 11);
  assert.deepEqual(previews, [1, 5, 9]);
  await assert.rejects(collectCatalogPages(async page => responseFor(page === 2 ? 1 : page), true), /səhifəsi düzgün deyil/);
});
test('storefront prices retain matching text across browser and server locales', () => {
  const { formatAzeriMoney } = load('src/lib/format-money.ts', ['formatAzeriMoney']);
  assert.equal(formatAzeriMoney(1234.5), '1.234,50\u00A0₼');
  assert.equal(formatAzeriMoney(-10.25, 'EUR'), '-10,25\u00A0€');
  assert.equal(formatAzeriMoney(NaN), '0,00\u00A0₼');
});

test('service worker bypasses private routes and only intercepts assets', () => {
  const listeners = {};
  vm.runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    self: { location: { origin: 'https://example.com' }, addEventListener: (name, fn) => { listeners[name] = fn; } },
    Set, URL,
  });
  for (const [pathname, mode, headers] of [['/admin', 'navigate', {}], ['/api/orders', 'cors', {}], ['/products', 'cors', { RSC: '1' }], ['/account', 'cors', {}]]) {
    let intercepted = false;
    listeners.fetch({ request: { method: 'GET', url: `https://example.com${pathname}`, mode, headers: new Headers(headers) }, respondWith: () => { intercepted = true; } });
    assert.equal(intercepted, false, pathname);
  }
});


test('CSRF tokens use keyed HMAC and reject altered signatures and headers', async () => {
  const jar = new Map();
  const api = load('src/lib/csrf.ts', ['generateCsrfToken', 'validateCsrfToken'], {
    createHmac, timingSafeEqual, randomBytes, crypto: webcrypto, Buffer,
    process: { env: { CSRF_SECRET: 'test-secret-with-at-least-32-characters', NODE_ENV: 'test' } },
    cookies: async () => ({
      set: (name, value) => jar.set(name, value),
      get: name => jar.has(name) ? { value: jar.get(name) } : undefined,
    }),
  });
  const token = await api.generateCsrfToken();
  const request = { headers: new Headers({ 'x-csrf-token': token }) };
  assert.equal(await api.validateCsrfToken(request), true);
  assert.equal(await api.validateCsrfToken({ headers: new Headers({ 'x-csrf-token': 'wrong' }) }), false);
  jar.set('csrf_token', `${token}.forged`);
  assert.equal(await api.validateCsrfToken(request), false);
});
