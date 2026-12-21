import { db, type DB } from '@/lib/db';
import { financeAccounts, financeLedger } from '@/lib/db/schema';
import { eq, sql, type SQL } from 'drizzle-orm';
import { financeAccountFields } from '@/lib/commerce/finance-contracts';

export const financeAccountSchema = financeAccountFields.extend({
  currency: financeAccountFields.shape.currency.default('AZN'),
});
export function readFinanceAccounts(condition?: SQL, database: Pick<DB, 'select'> = db) {
  return database.select({
    id: financeAccounts.id, name: financeAccounts.name, type: financeAccounts.type, currency: financeAccounts.currency,
    balance: sql<string>`coalesce(sum(case when ${financeLedger.type} = 'in' then ${financeLedger.amount} when ${financeLedger.type} = 'out' then -${financeLedger.amount} else 0 end), 0)`,
  }).from(financeAccounts).leftJoin(financeLedger, eq(financeLedger.accountId, financeAccounts.id))
    .where(condition).groupBy(financeAccounts.id, financeAccounts.name, financeAccounts.type, financeAccounts.currency).orderBy(financeAccounts.name);
}
export function financeConflict(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  const value = error as { code?: string; cause?: { code?: string } };
  return (value.code ?? value.cause?.code) === '23503';
}
