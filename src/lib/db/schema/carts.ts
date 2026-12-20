// ============================================================
// 1. src/lib/db/schema/carts.ts – ƏLAVƏ SAHƏLƏR
// ============================================================
import { pgTable, uuid, varchar, text, timestamp, decimal, integer, boolean, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { users } from './users';
import { products } from './products';
import { productVariants } from './products';

export const carts = pgTable('carts', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  status: varchar('status', { length: 20 }).default('active'), // active, ordered, completed, custom
  isCustom: boolean('is_custom').default(false), // ✅ əlavə: custom basket flag
  customNote: text('custom_note'), // ✅ istifadəçinin əlavə qeydi
  deliveryDate: timestamp('delivery_date'),
  deliveryTimeSlot: varchar('delivery_time_slot', { length: 50 }),
  customerNote: text('customer_note'),
  customerPhone: varchar('customer_phone', { length: 20 }),
  adminNote: text('admin_note'), // ✅ admin qeydi
  totalQuoted: decimal('total_quoted', { precision: 10, scale: 2 }),
  quotedAt: timestamp('quoted_at'),
  confirmedAt: timestamp('confirmed_at'),
  orderId: uuid('order_id'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (table: { userId: any; status: any; orderId: any; createdAt: any; }) => ({
  userIdIdx: index('carts_user_id_idx').on(table.userId),
  statusIdx: index('carts_status_idx').on(table.status),
  orderIdIdx: index('carts_order_id_idx').on(table.orderId),
  createdAtIdx: index('carts_created_at_idx').on(table.createdAt),
}));

export const cartItems = pgTable('cart_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  cartId: uuid('cart_id').notNull().references(() => carts.id, { onDelete: 'cascade' }),
  productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
  variantId: uuid('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
  customName: varchar('custom_name', { length: 255 }),
  customPrice: decimal('custom_price', { precision: 10, scale: 2 }),
  adminPrice: decimal('admin_price', { precision: 10, scale: 2 }),
  quantity: integer('quantity').default(1),
  note: text('note'),
  isCustomItem: boolean('is_custom_item').default(false), // ✅ bu item customdursa
  isAvailable: boolean('is_available').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (table: { cartId: any; productId: any; variantId: any; }) => ({
  cartIdIdx: index('cart_items_cart_id_idx').on(table.cartId),
  productIdIdx: index('cart_items_product_id_idx').on(table.productId),
  variantIdIdx: index('cart_items_variant_id_idx').on(table.variantId),
  uniqueCartItem: uniqueIndex('cart_items_unique_cart_product_variant').on(table.cartId, table.productId, table.variantId),
}));