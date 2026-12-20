-- 008_basket_product_highlight.sql
-- Hər səbət tərkib sətri üçün "ulduz məhsul" (highlight) flag-i.
-- Storefront-da bu məhsullar ulduz badge-i ilə göstərilir.

ALTER TABLE "basket_products"
  ADD COLUMN IF NOT EXISTS "highlight" boolean DEFAULT false NOT NULL;

CREATE INDEX IF NOT EXISTS "basket_products_basket_highlight_idx"
  ON "basket_products" ("basket_id") WHERE "highlight" = true;
