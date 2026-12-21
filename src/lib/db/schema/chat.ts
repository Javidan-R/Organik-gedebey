// src/lib/db/schema/chat.ts

import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  index,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './users';

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    sessionId: varchar('session_id', { length: 255 }).notNull(),
    text: text('text').notNull(),
    isCustomer: boolean('is_customer').default(true).notNull(),
    isAdmin: boolean('is_admin').default(false).notNull(),
    status: varchar('status', { length: 20 }).default('sent').notNull(),
    isRead: boolean('is_read').default(false).notNull(),
    readAt: timestamp('read_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdIdx: index('chat_messages_user_id_idx').on(table.userId),
    sessionIdIdx: index('chat_messages_session_id_idx').on(table.sessionId),
    createdAtIdx: index('chat_messages_created_at_idx').on(table.createdAt),
    isReadIdx: index('chat_messages_is_read_idx').on(table.isRead),
  })
);

export const chatSessions = pgTable(
  'chat_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    sessionId: varchar('session_id', { length: 255 }).notNull().unique(), // Burada artiq unique() var
    customerName: varchar('customer_name', { length: 255 }),
    customerEmail: varchar('customer_email', { length: 255 }),
    customerPhone: varchar('customer_phone', { length: 20 }),
    status: varchar('status', { length: 20 }).default('active').notNull(),
    assignedTo: uuid('assigned_to').references(() => users.id),
    lastMessageAt: timestamp('last_message_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    closedAt: timestamp('closed_at'),
  },
  (table) => ({
    userIdIdx: index('chat_sessions_user_id_idx').on(table.userId),
    // Sütunun özü unique() olduğu üçün ayrıca sessionIdIdx yazmağa ehtiyac yoxdur.
    statusIdx: index('chat_sessions_status_idx').on(table.status),
    assignedToIdx: index('chat_sessions_assigned_to_idx').on(table.assignedTo),
    lastMessageAtIdx: index('chat_sessions_last_message_at_idx').on(table.lastMessageAt),
  })
);