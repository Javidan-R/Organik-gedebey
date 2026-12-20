// src/lib/db/schema/pickup-slots.ts

import {
  pgTable,
  uuid,
  timestamp,
  time,
  integer,
  boolean,
  text,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { pickupSlotStatusEnum } from './enums';

export const pickupSlots = pgTable(
  'pickup_slots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    date: timestamp('date', { withTimezone: true }).notNull(),
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
    capacity: integer('capacity').notNull().default(5),
    booked: integer('booked').notNull().default(0),
    status: pickupSlotStatusEnum('status').default('AVAILABLE').notNull(),
    isHoliday: boolean('is_holiday').default(false),
    isLunchBreak: boolean('is_lunch_break').default(false),
    notes: text('notes'),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    dateIdx: index('pickup_slots_date_idx').on(table.date),
    statusIdx: index('pickup_slots_status_idx').on(table.status),
    dateStartIdx: index('pickup_slots_date_start_idx').on(table.date, table.startTime),
  })
);