const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');
const { audit, matchesRoute, routeFor } = require('./audit-routes.cjs');

test('maps App Router groups without exposing private or slot folders', () => {
  assert.equal(routeFor(path.resolve('src/app/(storefront)/products/[slug]/page.tsx')), '/products/[slug]');
  assert.equal(routeFor(path.resolve('src/app/@slot/private/page.tsx')), '/private');
  assert.equal(routeFor(path.resolve('src/app/_internal/page.tsx')), null);
  assert.equal(matchesRoute('/products/[slug]', '/products/bal'), true);
  assert.equal(matchesRoute('/products/[slug]', '/products/bal/detail'), false);
  assert.equal(matchesRoute('/help/[...segments]', '/help'), false);
  assert.equal(matchesRoute('/help/[[...segments]]', '/help'), true);
});

test('reports a missing target and a wrong method despite the matching dynamic route', () => {
  const sources = {
    'src/app/api/records/[id]/route.ts': 'export async function PUT() {}',
    'src/app/api/records/current/route.ts': 'export async function GET() {}',
    'src/app/guest/page.tsx': `
      adminFetch('/api/records/current', { method: 'PUT' });
      adminFetch(\`/api/records/\${id}\`, { method: 'PUT' });
      router.push('/missing');
      const endpoint = \`/api/records/\${id}\`;
      adminFetch(\`\${endpoint}?details=1\`, { method: 'PUT' });
      { const endpoint = '/missing-local'; router.push(endpoint); }
      window.open('/asset.png');
      fetch(externalRequest);
    `,
  };
  const files = new Map(Object.entries(sources).map(([file, code]) => [path.resolve(file), code]));
  const report = audit({
    files: [...files.keys()],
    assets: new Set(['/asset.png']),
    load: file => ts.createSourceFile(file, files.get(file), ts.ScriptTarget.Latest, true),
  });
  assert.deepEqual(report.diagnostics.map(item => item.target), ['/api/records/current', '/missing', '/missing-local']);
  assert.equal(report.parameterized, 2);
  assert.equal(report.dynamic.length, 1);
});
