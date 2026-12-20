import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '@/lib/db/schema';
import { databaseOptions } from '@/lib/db/options';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is required');
const { url, options } = databaseOptions(connectionString);
const databaseGlobals = globalThis as unknown as { yaylaqSql?: ReturnType<typeof postgres> };
// One pool per server process, including hot reloads and legacy import paths.
export const sqlClient = databaseGlobals.yaylaqSql ?? postgres(url, options);
databaseGlobals.yaylaqSql = sqlClient;
export const db = drizzle(sqlClient, { schema });
export type DB = typeof db;
export type Transaction = Parameters<Parameters<DB['transaction']>[0]>[0];
export async function closeDb() {
  await sqlClient.end({ timeout: 5 });
  if (databaseGlobals.yaylaqSql === sqlClient) delete databaseGlobals.yaylaqSql;
}
export default db;
