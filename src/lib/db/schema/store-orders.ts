// src/lib/db/schema/store-orders.ts
// "Sabahkı Mağaza Sifarişi" — axşam：adminlər sabah mağazaya gələcək
// məhsulları kateqoriya üzrə planlaşdırır; qəbul olunanda stok +
// "Bu Gün Gələnlər" statusu avtomatik yenilənir.
import { pgTable, uuid, varchar, text, integer, decimal, timestamp, date, index } from 'drizzle-orm/pg-core';
import { products, productVariants } from './products';
import { users } from './users';

export const STORE_ORDER_STATUSES = ['PLANNED', 'RECEIVED', 'CANCELLED'] as const;
export type StoreOrderStatus = (typeof STORE_ORDER_STATUSES)[number];

export const storeOrderPlans = pgTable(
  'store_order_plans',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // Hədəf tarix — məhsulun mağazaya düşməli olduğu gün (adətən sabah)
    planDate: date('plan_date', { mode: 'string' }).notNull(),
    productId: uuid('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id').notNull().references(() => productVariants.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull(),
    // Təxmini alış qiyməti (AZN) — qəbul zamanı çəkini yeniləmək üçün
    unitCost: decimal('unit_cost', { precision: 10, scale: 2 }),
    note: text('note'),
    status: varchar('status', { length: 16 }).notNull().default('PLANNED'),
    receivedAt: timestamp('received_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    dateIdx: index('store_order_plan_date_idx').on(table.planDate),
    statusIdx: index('store_order_plan_status_idx').on(table.status),
    productIdx: index('store_order_plan_product_idx').on(table.productId),
  })
);
