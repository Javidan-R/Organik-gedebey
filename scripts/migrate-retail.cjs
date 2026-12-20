const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { loadEnvConfig } = require('@next/env');
const postgres = require('postgres');

const migrations = require('./lib/retail-migrations.cjs');

async function migrate() {
  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  const sql = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 8 });
  try {
    await sql.begin(async tx => {
      await tx`SET LOCAL lock_timeout = '5s'`;
      await tx`SELECT pg_advisory_xact_lock(79300401)`;
      const [schema] = await tx`SELECT to_regclass('retail_entries') IS NOT NULL AS ledger,
        EXISTS (SELECT FROM pg_attribute WHERE attrelid = to_regclass('retail_entries')
          AND attname = 'supplier' AND NOT attisdropped) AS workspace,
        EXISTS (SELECT FROM pg_constraint WHERE conrelid = to_regclass('retail_entries')
          AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%receipt%product_id IS NULL%') AS quick,
        EXISTS (SELECT FROM pg_attribute WHERE attrelid = to_regclass('retail_audit')
          AND attname = 'reason' AND NOT attisdropped) AS reason`;
      for (const [index, applied] of [schema.ledger, schema.workspace, schema.quick, schema.reason].entries()) {
        if (!applied) await tx.unsafe(readFileSync(join(__dirname, '../prisma/migrations', migrations[index], 'migration.sql'), 'utf8'));
      }
    });
    console.log('Retail ledger schema is ready.');
  } finally {
    await sql.end({ timeout: 2 });
  }
}

migrate().catch(error => {
  console.error('Retail migration failed:', error.code ?? error.message);
  process.exitCode = 1;
});
