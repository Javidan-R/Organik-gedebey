BEGIN;

CREATE INDEX IF NOT EXISTS inventory_logs_type_date_idx
  ON inventory_logs (type, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS finance_ledger_account_date_idx
  ON finance_ledger (account_id, date);

COMMIT;
