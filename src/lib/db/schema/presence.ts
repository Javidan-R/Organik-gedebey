import { pgTable, varchar, timestamp, index, primaryKey } from 'drizzle-orm/pg-core';
/** Short-lived anonymous sessions. Never stores customer names, IP addresses or emails. */
export const storefrontPresence = pgTable('storefront_presence', {
  sessionHash: varchar('session_hash', { length: 64 }).notNull(),
  path: varchar('path', { length: 220 }).notNull(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({
  pk: primaryKey({ columns: [table.sessionHash, table.path] }),
  recent: index('storefront_presence_recent_idx').on(table.lastSeenAt),
  pathRecent: index('storefront_presence_path_recent_idx').on(table.path, table.lastSeenAt),
}));
