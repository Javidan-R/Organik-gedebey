import { pgTable, uuid, varchar, text, integer, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { users } from './users';
import { orders } from './orders';

/* ─── Bonus hərəkətləri jurnalı ──────────────────────────────────────────
   amount qəpik (1/100 ₼) ilə, işarəlidir: EARN +, REDEEM/CLAWBACK −.
   balance_after hər sətirdə növbəti balansı saxlayır — auditable ledger. */
export const bonusTransactions = pgTable(
  'bonus_transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    kind: varchar('kind', { length: 10 }).notNull(), // 'EARN' | 'REDEEM' | 'CLAWBACK' | 'RESTORE'
    amount: integer('amount').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    pointsSpent: integer('points_spent'),
    operationId: uuid('operation_id'),
    note: text('note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index('bonus_transactions_user_idx').on(table.userId, table.createdAt),
    operationIdx: uniqueIndex('bonus_transactions_operation_idx').on(table.userId, table.operationId),
    orderIdx: index('bonus_transactions_order_idx').on(table.orderId),
  })
);
