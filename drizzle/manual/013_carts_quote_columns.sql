-- 013_carts_quote_columns.sql
-- carts cədvəlində custom basket / quote axını üçün REQUIRED kolonlar
-- (schema: src/lib/db/schema/carts.ts) — əvvəlki migration-larda yaradılmamışdı.

ALTER TABLE "carts"
  ADD COLUMN IF NOT EXISTS "customer_phone" varchar(20),
  ADD COLUMN IF NOT EXISTS "total_quoted" decimal(10,2),
  ADD COLUMN IF NOT EXISTS "quoted_at" timestamp,
  ADD COLUMN IF NOT EXISTS "confirmed_at" timestamp,
  ADD COLUMN IF NOT EXISTS "order_id" uuid;

CREATE INDEX IF NOT EXISTS "carts_order_id_idx" ON "carts" USING btree ("order_id");
