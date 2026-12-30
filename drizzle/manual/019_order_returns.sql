-- Sifariş qaytarma sorğuları (məhsul-sətiri bazlı, Trendyol tərzi)
CREATE TABLE IF NOT EXISTS order_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  order_item_id uuid NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  qty integer NOT NULL CHECK (qty > 0),
  reason text NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'REQUESTED',
  refund_amount numeric(10,2),
  admin_note text,
  decided_by uuid REFERENCES users(id) ON DELETE SET NULL,
  decided_at timestamp,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_returns_order_idx ON order_returns(order_id);
CREATE INDEX IF NOT EXISTS order_returns_user_idx ON order_returns(user_id);
CREATE INDEX IF NOT EXISTS order_returns_status_idx ON order_returns(status);
CREATE INDEX IF NOT EXISTS order_returns_item_idx ON order_returns(order_item_id);
