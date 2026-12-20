// Additive real-session analytics storage; never modifies customer/order records.
const fs = require('node:fs');
const path = require('node:path');
for (const file of ['.env', '.env.development', '.env.local', '.env.development.local']) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
}
const deadline = setTimeout(() => { console.error('Fresh planning migration timed out'); process.exit(1); }, 25_000);
(async () => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
  const sql = require('postgres')(process.env.DATABASE_URL, { max: 1, connect_timeout: 8, idle_timeout: 2 });
  try {
    await sql.begin(async tx => {
      await tx`SET LOCAL lock_timeout = '5s'`;
      await tx`SET LOCAL statement_timeout = '10s'`;
      await tx.unsafe(fs.readFileSync(path.join(__dirname, '../drizzle/manual/20261124_fresh_plans.sql'), 'utf8'));
      const [table] = await tx`select to_regclass('public.fresh_reservations') as name`;
      if (!table?.name) throw new Error('Fresh reservations table was not created');
      const fields = await tx`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'fresh_reservations'`;
      for (const name of ['payment_instructions','terms_version','refund_reference','updated_by']) if (!fields.some(field => field.column_name === name)) throw new Error('Fresh schema field missing: ' + name);
    });
    console.log('Fresh planning schema ready: campaigns, wishes, reservations and indexes.');
  } finally { await sql.end({ timeout: 1 }); }
})().catch(error => { console.error('Fresh planning migration failed:', error.code || error.message); process.exitCode = 1; }).finally(() => clearTimeout(deadline));
