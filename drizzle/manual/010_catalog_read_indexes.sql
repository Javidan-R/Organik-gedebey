-- Run outside a transaction so reads and writes can continue while indexes build.
CREATE INDEX CONCURRENTLY IF NOT EXISTS products_public_newest_idx
  ON products (created_at DESC, id ASC) WHERE archived = false;

CREATE INDEX CONCURRENTLY IF NOT EXISTS products_public_category_newest_idx
  ON products (category_id, created_at DESC, id ASC) WHERE archived = false;
