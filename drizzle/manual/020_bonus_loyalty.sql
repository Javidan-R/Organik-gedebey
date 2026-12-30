-- Bonus/loyalty sistemi: 10 ₼ → 0.50 ₼ (5%) bonus, checkout-da istifadə olunur
ALTER TABLE users ADD COLUMN IF NOT EXISTS bonus_balance integer NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS bonus_amount numeric(10,2) NOT NULL DEFAULT 0;

-- Bonus hərəkətləri jurnalı: EARN (təhvil sonrası qazanma), REDEEM
-- (checkout-da istifadə), CLawBACK (geri qaytarma/refund zamanı gerialma).
CREATE TABLE IF NOT EXISTS bonus_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  kind varchar(10) NOT NULL CHECK (kind IN ('EARN', 'REDEEM', 'CLAWBACK', 'RESTORE')),
  amount integer NOT NULL,               -- qəpik, işarəli: + qazanma, − istifadə
  balance_after integer NOT NULL,        -- əməliyyatdan sonrakı balans (qəpik)
  note text,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bonus_transactions_user_idx ON bonus_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bonus_transactions_order_idx ON bonus_transactions(order_id);
