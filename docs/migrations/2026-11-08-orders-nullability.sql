-- Review and apply through your deployment migration workflow; no rows are deleted.
-- Matches guest checkout and ON DELETE SET NULL ownership semantics.
BEGIN;
ALTER TABLE orders ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE orders ALTER COLUMN customer_email DROP NOT NULL;
COMMIT;
