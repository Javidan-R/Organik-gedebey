// Targeted, additive repair for the users.token_version schema mismatch.
const fs = require('node:fs');
const path = require('node:path');
for (const file of ['.env', '.env.development', '.env.local', '.env.development.local']) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
}
const deadline = setTimeout(() => { console.error('Auth migration timed out'); process.exit(1); }, 25_000);
(async () => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
  const sql = require('postgres')(process.env.DATABASE_URL, { max: 1, connect_timeout: 8, idle_timeout: 2 });
  try {
    await sql.begin(async tx => {
      await tx`SET LOCAL lock_timeout = '5s'`;
      await tx`SET LOCAL statement_timeout = '10s'`;
      await tx.unsafe(fs.readFileSync(path.join(__dirname, '../drizzle/manual/20261107_auth_token_version.sql'), 'utf8'));
      const [column] = await tx`select column_name from information_schema.columns where table_schema='public' and table_name='users' and column_name='token_version'`;
      if (!column) throw new Error('token_version was not added');
    });
    console.log('Auth schema repaired: users.token_version exists.');
  } finally { await sql.end({ timeout: 1 }); }
})().catch(error => { console.error('Auth migration failed:', error.code || error.message); process.exitCode = 1; }).finally(() => clearTimeout(deadline));
