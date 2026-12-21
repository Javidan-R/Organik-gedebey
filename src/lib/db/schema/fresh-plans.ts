import { pgTable, uuid, varchar, text, integer, decimal, boolean, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { users } from './users';
import { products, productVariants } from './products';
import { financeAccounts } from './finance';
import { orders } from './orders';

export const freshCampaigns = pgTable('fresh_campaigns', {
  id: uuid('id').primaryKey().defaultRandom(),
  productId: uuid('product_id').notNull().references(() => products.id),
  variantId: uuid('variant_id').notNull().references(() => productVariants.id),
  arrivalAt: timestamp('arrival_at', { withTimezone: true }).notNull(),
  cutoffAt: timestamp('cutoff_at', { withTimezone: true }).notNull(),
  capacity: integer('capacity').notNull(), maxPerCustomer: integer('max_per_customer').notNull().default(6),
  feePercent: decimal('fee_percent', { precision: 5, scale: 2 }).notNull(),
  paymentInstructions: text('payment_instructions').notNull(),
  enabled: boolean('enabled').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, t => [index('fresh_campaign_variant_idx').on(t.variantId)]);

export const freshWishes = pgTable('fresh_wishes', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  productId: uuid('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => [uniqueIndex('fresh_wish_owner_product_uq').on(t.userId, t.productId)]);

export const freshReservations = pgTable('fresh_reservations', {
  id: uuid('id').primaryKey(),
  campaignId: uuid('campaign_id').notNull().references(() => freshCampaigns.id),
  userId: uuid('user_id').notNull().references(() => users.id),
  quantity: integer('quantity').notNull(),
  unitPrice: decimal('unit_price', { precision: 10, scale: 2 }).notNull(),
  feePercent: decimal('fee_percent', { precision: 5, scale: 2 }).notNull(),
  feeTotal: decimal('fee_total', { precision: 10, scale: 2 }).notNull(),
  paymentInstructions: text('payment_instructions').notNull(),
  termsVersion: varchar('terms_version', { length: 32 }).notNull().default('fresh-percent-v1'),
  status: varchar('status', { length: 24 }).notNull().default('AWAITING_PAYMENT'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  paymentReference: varchar('payment_reference', { length: 120 }).unique(),
  refundReference: varchar('refund_reference', { length: 120 }).unique(),
  updatedBy: uuid('updated_by').references(() => users.id),
  accountId: uuid('account_id').references(() => financeAccounts.id),
  orderId: uuid('order_id').references(() => orders.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, t => [index('fresh_reservation_campaign_idx').on(t.campaignId), index('fresh_reservation_user_idx').on(t.userId)]);

/** Pulsuz istək sifarişi — gələcək məhsul üçün müştəri sifariş niyyəti.
 *  Kampaniya/ayırma sistemi ilə eyni 'upcoming' məhsul circle-ini bölüşür. */
export const freshRequests = pgTable('fresh_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  productId: uuid('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  variantId: uuid('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
  quantity: integer('quantity').notNull().default(1),
  note: text('note'),
  status: varchar('status', { length: 16 }).notNull().default('NEW'),
  adminNote: text('admin_note'),
  handledBy: uuid('handled_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, t => [
  index('fresh_request_user_idx').on(t.userId),
  index('fresh_request_status_idx').on(t.status),
  index('fresh_request_product_idx').on(t.productId),
]);
