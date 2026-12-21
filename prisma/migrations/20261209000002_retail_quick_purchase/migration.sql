-- Ümumi (məhsulsuz) mal qəbulu: "filankəsdən 100 manatlıq mal aldım".
-- Belə qeydlər məhsul stokuna təsir etmir, yalnız ümumi alış dəyərinə daxil olur.
ALTER TABLE retail_entries DROP CONSTRAINT retail_entries_check;
ALTER TABLE retail_entries ADD CHECK (
  (kind = 'expense' AND product_id IS NULL AND quantity = 0) OR
  (kind = 'receipt' AND product_id IS NULL AND quantity = 0) OR
  (kind = 'stock' AND product_id IS NOT NULL) OR
  (kind IN ('receipt', 'sale', 'damage') AND product_id IS NOT NULL AND quantity > 0)
);
