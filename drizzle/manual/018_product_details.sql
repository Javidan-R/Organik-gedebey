ALTER TABLE products
  ADD COLUMN IF NOT EXISTS benefits text[],
  ADD COLUMN IF NOT EXISTS usage_tips text[],
  ADD COLUMN IF NOT EXISTS certificates text[],
  ADD COLUMN IF NOT EXISTS allergens text[],
  ADD COLUMN IF NOT EXISTS storage_notes text[];
