import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '@/lib/db/schema';
import { databaseOptions } from '@/lib/db/options';

type SqlClient = ReturnType<typeof postgres>;
type DrizzleDB = PostgresJsDatabase<typeof schema>;

const databaseGlobals = globalThis as unknown as {
  yaylaqSql?: SqlClient;
  yaylaqDb?: DrizzleDB;
};

/* Lazy init: modul importu (məs. `next build` page-data collection)
   DATABASE_URL olmadan belə uğurlu keçir — xəta yalnız real
   sorğu icra olunanda atılır. */
function getSql(): SqlClient {
  if (!databaseGlobals.yaylaqSql) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is required');
    const { url, options } = databaseOptions(connectionString);
    databaseGlobals.yaylaqSql = postgres(url, options);
  }
  return databaseGlobals.yaylaqSql;
}

function getDb(): DrizzleDB {
  return (databaseGlobals.yaylaqDb ??= drizzle(getSql(), { schema }));
}

function bindInstance<T extends object>(resolve: () => T): T {
  return new Proxy({} as T, {
    get: (_target, prop) => {
      const instance = resolve() as Record<PropertyKey, unknown>;
      const value = instance[prop];
      return typeof value === 'function'
        ? (value as (...args: unknown[]) => unknown).bind(instance)
        : value;
    },
  });
}

/* sqlClient həm callable (tagged-template: sqlClient`SELECT ...`),
   həm obyekt metodlarına malikdir — apply + get trap-lərlə proxy. */
function lazySqlClient(): SqlClient {
  const callable = function () {} as unknown as SqlClient;
  return new Proxy(callable, {
    apply: (_target, _thisArg, args) =>
      (getSql() as unknown as (...a: unknown[]) => unknown)(...args),
    get: (_target, prop) => {
      const instance = getSql() as unknown as Record<PropertyKey, unknown>;
      const value = instance[prop];
      return typeof value === 'function'
        ? (value as (...args: unknown[]) => unknown).bind(instance)
        : value;
    },
  }) as SqlClient;
}

// One pool per server process, including hot reloads and legacy import paths.
export const sqlClient = lazySqlClient();
export const db = bindInstance(getDb);
export type DB = DrizzleDB;
export type Transaction = Parameters<Parameters<DB['transaction']>[0]>[0];
export async function closeDb() {
  const client = databaseGlobals.yaylaqSql;
  if (!client) return;
  await client.end({ timeout: 5 });
  delete databaseGlobals.yaylaqSql;
  delete databaseGlobals.yaylaqDb;
}
export default db;
