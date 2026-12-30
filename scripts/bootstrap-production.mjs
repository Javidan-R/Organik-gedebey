import { readFileSync } from 'node:fs';
import postgres from 'postgres';
import retailMigrations from './lib/retail-migrations.cjs';

async function bootstrap() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  const sql = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 8 });
  try {
    await sql.begin(async tx => {
      await tx`SET LOCAL search_path TO public`;
      await tx`SET LOCAL lock_timeout = '5s'`;
      await tx`SELECT pg_advisory_xact_lock(79300401)`;
      const [state] = await tx`SELECT EXISTS (
        SELECT FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p', 'v', 'm', 'f')
      ) OR EXISTS (
        SELECT FROM pg_type WHERE typnamespace = 'public'::regnamespace AND typtype IN ('e', 'd')
      ) AS occupied`;
      if (state.occupied) throw new Error('Bootstrap requires an empty public schema.');
      for (const file of [
        '../docs/migrations/production-baseline.sql',
        '../drizzle/manual/008_basket_product_highlight.sql',
        '../drizzle/manual/009_fresh_product_fields.sql',
        '../drizzle/manual/011_fresh_requests.sql',
        '../drizzle/manual/017_product_video.sql',
        '../drizzle/manual/018_product_details.sql',
        '../drizzle/manual/020_bonus_loyalty.sql',
        '../drizzle/manual/022_points_conversion.sql',
        ...retailMigrations.map(version => `../prisma/migrations/${version}/migration.sql`),
      ]) {
        await tx.unsafe(readFileSync(new URL(file, import.meta.url), 'utf8').replace(/^\s*BEGIN;\s*/i, '').replace(/\s*COMMIT;\s*$/i, ''));
      }
      // An empty schema can build these indexes inside its bootstrap transaction.
      for (const file of ['010_catalog_read_indexes.sql', '015_order_scope_indexes.sql']) {
        const indexes = readFileSync(new URL(`../drizzle/manual/${file}`, import.meta.url), 'utf8');
        await tx.unsafe(indexes.replaceAll('CREATE INDEX CONCURRENTLY', 'CREATE INDEX'));
      }
    });
    console.log('Application schema created.');
  } finally {
    await sql.end({ timeout: 2 });
  }
}

bootstrap().catch(error => {
  console.error('Bootstrap failed:', error.code ?? error.message);
  process.exitCode = 1;
});
