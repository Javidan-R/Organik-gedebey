// ============================================================
// src/lib/db/schema/adminLogs.ts
// Admin audit-log cədvəli — /api/admin/logs və POS satış (sales) route-u
// tərəfindən istifadə olunur. Əvvəllər `@/lib/db/schema` altında referans
// verilirdi, amma real cədvəl heç vaxt yaradılmamışdı (build-i sındıran bug).
// ============================================================

import {
  pgTable,
  uuid,
  varchar,
  jsonb,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './users';

export const adminLogs = pgTable(
  'admin_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    action: varchar('action', { length: 100 }).notNull(),
    entityType: varchar('entity_type', { length: 100 }),
    entityId: uuid('entity_id'),
    details: jsonb('details'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index('admin_logs_user_idx').on(table.userId),
    actionIdx: index('admin_logs_action_idx').on(table.action),
    entityIdx: index('admin_logs_entity_idx').on(table.entityType, table.entityId),
    createdAtIdx: index('admin_logs_created_at_idx').on(table.createdAt),
  })
);