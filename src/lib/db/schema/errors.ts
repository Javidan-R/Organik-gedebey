// src/lib/db/schema/errors.ts
// Error logging schema for monitoring and debugging

import { pgTable, serial, text, timestamp, boolean, jsonb } from 'drizzle-orm/pg-core';

export const errorLogs = pgTable('error_logs', {
  id: serial('id').primaryKey(),
  level: text('level').notNull(), // ERROR, WARNING, INFO, DEBUG
  message: text('message').notNull(),
  context: text('context'), // Additional context information
  path: text('path'), // URL path where error occurred
  method: text('method'), // HTTP method
  userId: text('user_id'), // User ID if available
  stackTrace: text('stack_trace'), // Stack trace if available
  metadata: jsonb('metadata'), // Additional error metadata
  resolved: boolean('resolved').default(false).notNull(),
  resolvedBy: text('resolved_by'), // Admin ID who resolved
  resolvedAt: timestamp('resolved_at'),
  timestamp: timestamp('timestamp').defaultNow().notNull(),
});
