const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
class AuthError extends Error { constructor(message, status) { super(message); this.status = status; } }
function load({ authenticated = false, csrf = false } = {}) {
  const stubs = {
    zod: require('zod'),
    '@/lib/whatsapp-link': { whatsappPhone: value => value },
    '@/lib/auth/staff-roles': { WHATSAPP_STAFF_ROLES: ['SUPERADMIN', 'ADMIN', 'MANAGER', 'SELLER'] },
    'next/server': { NextResponse: { json: (body, opts) => Response.json(body, opts) } },
    '@/lib/auth': { AuthError, requireAuth: async () => { if (!authenticated) throw new AuthError('Unauthorized', 401); } },
    '@/lib/csrf': { requireCsrf: async () => { if (!csrf) throw new AuthError('Forbidden', 403); } },
    '@/lib/db': { db: new Proxy({}, { get() { throw new Error('Database accessed'); } }) },
    '@/lib/db/schema': {}, 'drizzle-orm': {}, '@/lib/logger': { logger: { error() {} } },
    '@/lib/whatsapp': {}, nanoid: {}, '@/lib/pusher/server': {}, '@/lib/validation': {},
  };
  const code = ts.transpileModule(fs.readFileSync('src/app/api/whatsapp/inbox/route.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const mod = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name => stubs[name], mod, mod.exports);
  return mod.exports;
}
test('WhatsApp inbox requires admin authentication and CSRF for writes', async () => {
  const request = new Request('http://localhost/api/whatsapp/inbox');
  const unauthenticated = load();
  for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) assert.equal((await unauthenticated[method](request)).status, 401);
  const noCsrf = load({ authenticated: true });
  for (const method of ['POST', 'PATCH', 'DELETE']) assert.equal((await noCsrf[method](request)).status, 403);
  assert.equal(unauthenticated.PUT, undefined);
});
