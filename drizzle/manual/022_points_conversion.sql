BEGIN;
ALTER TABLE bonus_transactions DROP CONSTRAINT IF EXISTS bonus_transactions_kind_check;
ALTER TABLE bonus_transactions ADD CONSTRAINT bonus_transactions_kind_check CHECK (kind IN ('EARN','REDEEM','CLAWBACK','RESTORE','CONVERT'));
ALTER TABLE bonus_transactions ADD COLUMN IF NOT EXISTS points_spent integer;
ALTER TABLE bonus_transactions ADD COLUMN IF NOT EXISTS operation_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS bonus_transactions_operation_idx ON bonus_transactions(user_id, operation_id);
COMMIT;
