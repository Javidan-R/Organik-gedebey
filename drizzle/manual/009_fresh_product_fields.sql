-- 009_fresh_product_fields.sql
-- "Bu Gün Gələnlər" səhifəsinin məhsul səviyyəli marketinq sahələri.
-- Əvvəl yalnız admin panelin lokal state-ində idi — səhifə yenilənəndə itirdi.

ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "arrived_at" timestamp,
  ADD COLUMN IF NOT EXISTS "fresh_label" varchar(60),
  ADD COLUMN IF NOT EXISTS "is_hot" boolean DEFAULT false NOT NULL,
  ADD COLUMN IF NOT EXISTS "upcoming_time" varchar(60),
  ADD COLUMN IF NOT EXISTS "flash_deal_start" timestamp,
  ADD COLUMN IF NOT EXISTS "flash_deal_end" timestamp;

-- "İsti" məhsulların storefront sorğuları üçün
CREATE INDEX IF NOT EXISTS "products_is_hot_idx"
  ON "products" ("is_hot") WHERE "is_hot" = true;
