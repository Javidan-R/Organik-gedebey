// Read-only connectivity and schema probe. Never prints credentials or customer records.
const { loadEnvConfig } = require('@next/env');
const path = require('node:path');
const { collectSchemaColumns, compareSchemaColumns } = require('./lib/db-schema-contract.cjs');
// Explicit URLs from CI or deploy environments always take precedence.
if (process.env.DATABASE_URL === undefined) {
  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production');
}
const deadline = setTimeout(() => { console.error('DB probe exceeded 20 seconds'); process.exit(1); }, 20_000);
(async () => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL missing');
  console.log('Loading PostgreSQL driver');
  const postgres = require('postgres');
  console.log('Connecting in read-only mode');
  const sql = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 8, idle_timeout: 2 });
  try {
    await sql.begin('read only', async tx => {
      await tx`set local statement_timeout = '5000ms'`;
      const required = [
        'users', 'orders', 'order_items', 'daily_summaries', 'finance_ledger',
        'products', 'product_variants', 'basket_templates', 'baskets', 'basket_variants',
        'daily_snapshots', 'product_daily_stats', 'category_daily_stats', 'hourly_sales_stats',
        'notifications', 'pickup_slots', 'carts', 'cart_items', 'web_vitals', 'error_logs',
        'about_us_sections', 'about_us_regions', 'about_us_stats', 'fresh_requests',
      ];
      const tables = await tx`select table_name from information_schema.tables where table_schema = 'public' and table_name in ${sql(required)}`;
      const found = new Set(tables.map(row => row.table_name));
      const missing = required.filter(name => !found.has(name));
      console.log('DB connected; required tables:', found.size, '/', required.length);
      if (missing.length) console.log('Missing tables:', missing.join(', '));
      const columns = await tx`select table_name, column_name, is_nullable, data_type from information_schema.columns where table_schema = 'public' and ((table_name = 'users' and column_name = 'token_version') or (table_name = 'orders' and column_name in ('user_id', 'customer_email'))) order by table_name, column_name`;
      console.log('Auth/order schema compatibility:', JSON.stringify(columns));
      const contracts = ['users.token_version', 'orders.user_id', 'orders.customer_email'];
      const foundColumns = new Set(columns.map(column => column.table_name + '.' + column.column_name));
      const missingColumns = contracts.filter(column => !foundColumns.has(column));
      if (missingColumns.length) console.log('Missing columns:', missingColumns.join(', '));

      const recommended = ['products_public_newest_idx', 'products_public_category_newest_idx', 'web_vitals_created_at_idx', 'orders_user_newest_idx', 'orders_courier_newest_idx'];
      const indexes = await tx`
        select index_table.relname as indexname, entry.indisvalid and entry.indisready as usable
        from pg_index entry
        join pg_class index_table on index_table.oid = entry.indexrelid
        join pg_namespace namespace on namespace.oid = index_table.relnamespace
        where namespace.nspname = 'public' and index_table.relname in ${sql(recommended)}
      `;
      const foundIndexes = new Set(indexes.filter(row => row.usable).map(row => row.indexname));
      const missingIndexes = recommended.filter(index => !foundIndexes.has(index));
      console.log('Read-path indexes:', foundIndexes.size, '/', recommended.length);
      if (missingIndexes.length) {
        console.log('Missing or unusable indexes:', missingIndexes.join(', '));
        if (process.argv.includes('--require-indexes')) process.exitCode = 1;
      }
      const expected = collectSchemaColumns(path.resolve(__dirname, '../src/lib/db/schema'));
      const liveColumns = await tx`
        select table_name, column_name from information_schema.columns where table_schema = 'public'
      `;
      const diff = compareSchemaColumns(expected, liveColumns);
      console.log('Drizzle contract:', diff.tableCount, 'tables,', diff.columnCount, 'declared columns');
      console.log('Schema drift:', diff.missingTables.length, 'missing tables,', diff.missingColumns.length, 'missing columns');
      if (diff.missingTables.length) console.log('Drizzle tables missing:', diff.missingTables.join(', '));
      if (diff.missingColumns.length) console.log('Drizzle columns missing:', diff.missingColumns.join(', '));
      if (diff.missingTables.length || diff.missingColumns.length) process.exitCode = 1;

      if (missing.length || missingColumns.length) process.exitCode = 1;

    });
  } finally { await sql.end({ timeout: 1 }); }
})().catch(error => { console.error('DB check failed:', error.code || error.message); process.exitCode = 1; }).finally(() => clearTimeout(deadline));
