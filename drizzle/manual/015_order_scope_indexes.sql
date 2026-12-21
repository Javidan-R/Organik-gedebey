-- Run outside a transaction on a populated database.
CREATE INDEX CONCURRENTLY IF NOT EXISTS orders_user_newest_idx
  ON orders (user_id, created_at DESC, id DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS orders_courier_newest_idx
  ON orders (courier_id, created_at DESC, id DESC) WHERE courier_id IS NOT NULL;
