// Safe HTTP route verification against an existing local Next server.
const path = require('node:path');
const { routeFor, walk } = require('./audit-routes.cjs');

const origin = new URL(process.argv[2] || 'http://localhost:3000');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) || !['http:', 'https:'].includes(origin.protocol)) {
  throw new Error('Loopback HTTP origin required');
}

const pages = walk(path.resolve('src/app'))
  .filter(file => /\/page\.[jt]sx?$/.test(file))
  .map(routeFor)
  .filter(Boolean);

const protectedApi = [
  '/api/admin/errors', '/api/admin/finance/accounts', '/api/admin/orders',
  '/api/admin/products', '/api/admin/users', '/api/metrics/vitals', '/api/notifications',
];
const publicApi = [
  '/api/products?limit=1&includeCategories=false', '/api/baskets?limit=1',
  '/api/basket-templates', '/api/categories',
];
const missingPageSamples = [
  '/products/yaylaq-smoke-missing-product',
  '/baskets/yaylaq-smoke-missing-basket',
  '/categories/yaylaq-smoke-missing-category',
  '/yaylaq-smoke-missing-page',
];

async function probe(target, expected, label) {
  try {
    const start = performance.now();
    const response = await fetch(new URL(target, origin), {
      redirect: 'manual',
      signal: AbortSignal.timeout(80_000),
    });
    const streamed404 = label === 'missing page' && response.status === 200
      && /<meta\s+name=["']robots["']\s+content=["']noindex["']/i.test(await response.text());
    if (!response.bodyUsed) await response.body?.cancel();
    const pass = expected.includes(response.status) || streamed404;
    return { target, label: streamed404 ? 'streamed not-found' : label, status: response.status, ms: Math.round(performance.now() - start), pass };
  } catch (error) {
    return { target, label, status: error.cause?.code ?? error.name, pass: false };
  }
}

async function readSample(endpoint, key) {
  const response = await fetch(new URL(endpoint, origin), { signal: AbortSignal.timeout(70_000) });
  if (!response.ok) return null;
  const data = await response.json();
  const slug = (Array.isArray(data) ? data : data[key])?.find(entry => typeof entry.slug === 'string')?.slug;
  return slug ? encodeURIComponent(slug) : null;
}

async function main() {
  const staticPages = [...new Set(pages.filter(page => !page.includes('[')))];
  const planned = staticPages.map(target => ({
    target,
    label: 'page',
    expected: [200, 301, 302, 303, 307, 308],
  }));
  planned.push(
    ...missingPageSamples.map(target => ({ target, label: 'missing page', expected: [404] })),
    ...publicApi.map(target => ({ target, label: 'public API', expected: [200] })),
    ...protectedApi.map(target => ({ target, label: 'protected API without session', expected: [401, 403] })),
  );

  const samples = await Promise.allSettled([
    readSample(publicApi[0], 'products'),
    readSample(publicApi[1], 'baskets'),
    readSample(publicApi[3], 'categories'),
  ]);
  const sampleGroups = ['products', 'baskets', 'categories'];
  for (const [index, sample] of samples.entries()) {
    if (sample.status === 'fulfilled' && sample.value) {
      planned.push({ target: '/' + sampleGroups[index] + '/' + sample.value, label: 'catalog detail', expected: [200] });
    } else {
      console.log('SKIP dynamic detail sample:', sampleGroups[index]);
    }
  }

  let cursor = 0;
  const results = [];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (cursor < planned.length) {
      const item = planned[cursor++];
      const result = await probe(item.target, item.expected, item.label);
      results.push(result);
      console.log(`${result.pass ? 'OK' : 'FAIL'} ${result.status} ${result.target} ${result.ms ?? '-'}ms · ${result.label}`);
    }
  }));
  const failures = results.filter(result => !result.pass).length;
  console.log(`${results.length - failures}/${results.length} passed. Protected page content requires an authenticated browser session.`);
  if (failures) process.exitCode = 1;
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
