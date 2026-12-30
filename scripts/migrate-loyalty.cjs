const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { loadEnvConfig } = require('@next/env');
const postgres = require('postgres');

async function migrate() {
  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const sql = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 8 });
  try {
    await sql.begin(async tx => {
      await tx`set local lock_timeout = '5s'`;
      await tx`select pg_advisory_xact_lock(79300422)`;
      const base = readFileSync(join(__dirname, '../drizzle/manual/020_bonus_loyalty.sql'), 'utf8');
      const conversion = readFileSync(join(__dirname, '../drizzle/manual/022_points_conversion.sql'), 'utf8').replace(/^\s*BEGIN;\s*/i, '').replace(/\s*COMMIT;\s*$/i, '');
      await tx.unsafe(base);
      await tx.unsafe(conversion);
    });
    const [result] = await sql`select count(*)::int as columns from information_schema.columns where table_schema='public' and table_name='bonus_transactions' and column_name in ('points_spent','operation_id')`;
    if (result.columns !== 2) throw new Error('Bonus columns missing');
    console.log('Loyalty schema verified: points_spent and operation_id present.');
  } finally { await sql.end({ timeout: 2 }); }
}
migrate().catch(error => { console.error('Loyalty migration failed:', error.code || error.name); process.exitCode = 1; });
