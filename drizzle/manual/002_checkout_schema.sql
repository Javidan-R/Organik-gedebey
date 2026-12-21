BEGIN;

DO $$
BEGIN
  CREATE TYPE pickup_status AS ENUM ('PENDING', 'PREPARING', 'READY', 'COLLECTED', 'EXPIRED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS pickup_date timestamp,
  ADD COLUMN IF NOT EXISTS pickup_time time,
  ADD COLUMN IF NOT EXISTS pickup_time_slot varchar(50),
  ADD COLUMN IF NOT EXISTS pickup_slot_id uuid REFERENCES pickup_slots(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS estimated_ready_at timestamp,
  ADD COLUMN IF NOT EXISTS pickup_status pickup_status;

ALTER TABLE orders ALTER COLUMN pickup_status SET DEFAULT 'PENDING';
CREATE INDEX IF NOT EXISTS orders_pickup_date_idx ON orders (pickup_date);
CREATE INDEX IF NOT EXISTS orders_pickup_slot_idx ON orders (pickup_slot_id);
CREATE INDEX IF NOT EXISTS orders_pickup_status_idx ON orders (pickup_status);

ALTER TABLE cart_items
  ADD COLUMN IF NOT EXISTS admin_price numeric(10, 2),
  ADD COLUMN IF NOT EXISTS is_available boolean DEFAULT true;

COMMIT;
