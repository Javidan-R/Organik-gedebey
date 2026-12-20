BEGIN;

-- Preserve historical rows while enforcing the business rules for new writes.
ALTER TABLE finance_purchases
  ADD CONSTRAINT finance_purchases_amounts_valid CHECK (
    qty > 0 AND unit_cost >= 0 AND coalesce(paid, 0) >= 0
    AND coalesce(paid, 0) <= qty * unit_cost
    AND (coalesce(paid, 0) = 0 OR account_id IS NOT NULL)
  ) NOT VALID;

ALTER TABLE finance_payments
  ADD CONSTRAINT finance_payments_positive_amount CHECK (amount > 0) NOT VALID;

COMMIT;
