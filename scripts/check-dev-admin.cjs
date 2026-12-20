// Exercises the configured development login without printing credentials or cookie tokens.
const fs = require('node:fs');
for (const file of ['.env', '.env.development', '.env.local', '.env.development.local']) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
}
(async () => {
  const email = process.env.DEV_ADMIN_EMAIL || process.env.SEED_ADMIN_EMAIL;
  const password = process.env.DEV_ADMIN_PASSWORD || process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) throw new Error('Development admin credentials are not configured');
  const response = await fetch('http://localhost:3000/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(30000) });
  const data = await response.json().catch(() => ({}));
  console.log('Dev admin login:', response.status, data.success ? 'success' : data.code || 'failed');
  if (!response.ok || !data.success) { process.exitCode = 1; return; }
  console.log('Admin identity matches configured Yaylaq email:', data.user?.email?.toLowerCase() === email.toLowerCase());
  console.log('Session cookie returned:', Boolean(response.headers.get('set-cookie')));
})().catch(error => { console.error('Login check failed:', error.cause?.code || error.code || error.name); process.exitCode = 1; });
