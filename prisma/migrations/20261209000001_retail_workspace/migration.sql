ALTER TABLE retail_products ADD COLUMN category text NOT NULL DEFAULT 'Digər',
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE retail_entries ADD COLUMN supplier text NOT NULL DEFAULT '';
ALTER TABLE retail_entries DROP CONSTRAINT retail_entries_kind_check;
ALTER TABLE retail_entries ADD CHECK (kind IN ('receipt', 'sale', 'damage', 'expense', 'stock'));
ALTER TABLE retail_entries DROP CONSTRAINT retail_entries_check;
ALTER TABLE retail_entries ADD CHECK (
  (kind = 'expense' AND product_id IS NULL AND quantity = 0) OR
  (kind = 'stock' AND product_id IS NOT NULL) OR
  (kind IN ('receipt', 'sale', 'damage') AND product_id IS NOT NULL AND quantity > 0)
);
ALTER TABLE retail_settings ALTER COLUMN margin_target SET DEFAULT 20;
ALTER TABLE retail_products ALTER COLUMN minimum_quantity TYPE decimal(10,3) USING minimum_quantity::numeric / 1000;
ALTER TABLE retail_entries
  ALTER COLUMN quantity TYPE decimal(10,3) USING quantity::numeric / 1000,
  ALTER COLUMN stock_quantity TYPE decimal(10,3) USING stock_quantity::numeric / 1000,
  ALTER COLUMN price TYPE decimal(12,2) USING price::numeric / 100,
  ALTER COLUMN discount TYPE decimal(12,2) USING discount::numeric / 100,
  ALTER COLUMN amount TYPE decimal(12,2) USING amount::numeric / 100,
  ALTER COLUMN cost TYPE decimal(12,2) USING cost::numeric / 100,
  ALTER COLUMN stock_value TYPE decimal(12,2) USING stock_value::numeric / 100;
UPDATE retail_settings SET margin_target = 20 WHERE margin_target = 30;

-- Older versions could store an encoded JSON string instead of a JSON object.
UPDATE retail_day_closes SET snapshot = (snapshot #>> '{}')::jsonb WHERE jsonb_typeof(snapshot) = 'string';
UPDATE retail_audit SET before_state = (before_state #>> '{}')::jsonb WHERE jsonb_typeof(before_state) = 'string';
UPDATE retail_audit SET after_state = (after_state #>> '{}')::jsonb WHERE jsonb_typeof(after_state) = 'string';

-- Separate read models share the inventory journal and its transaction ordering.
CREATE VIEW retail_goods_receipts AS
SELECT id, day AS date, product_id, quantity AS qty, price AS unit_cost, supplier, note, amount
FROM retail_entries WHERE kind = 'receipt';

CREATE VIEW retail_sales AS
SELECT id, day AS date, product_id, quantity AS qty, price AS unit_price, discount, note,
       amount AS net_amount, cost AS cogs
FROM retail_entries WHERE kind = 'sale';

CREATE VIEW retail_damage AS
SELECT id, day AS date, product_id, quantity AS qty, category AS reason, cost AS cost_value, note
FROM retail_entries WHERE kind = 'damage';

CREATE VIEW retail_expenses AS
SELECT id, day AS date, category, amount, note FROM retail_entries WHERE kind = 'expense';

CREATE VIEW retail_stock AS
SELECT DISTINCT ON (product_id) product_id, stock_quantity AS qty,
       round(stock_value / nullif(stock_quantity, 0), 2) AS cost_price,
       stock_value AS value, day AS updated_at
FROM retail_entries WHERE product_id IS NOT NULL
ORDER BY product_id, day DESC, sequence DESC;

CREATE VIEW retail_daily_snapshots AS
SELECT day AS date, ((((snapshot->'summary')->>'revenue')::numeric) / 100)::decimal(12,2) AS revenue,
       ((((snapshot->'summary')->>'cogs')::numeric) / 100)::decimal(12,2) AS cogs,
       ((((snapshot->'summary')->>'gross')::numeric) / 100)::decimal(12,2) AS gross_profit,
       ((snapshot->'summary')->>'margin')::numeric AS margin_pct,
       ((((snapshot->'summary')->>'damage')::numeric) / 100)::decimal(12,2) AS damage_loss,
       ((((snapshot->'summary')->>'expenses')::numeric) / 100)::decimal(12,2) AS total_expense,
       ((((snapshot->'summary')->>'net')::numeric) / 100)::decimal(12,2) AS net_profit,
       ((((snapshot->'summary')->>'stockValue')::numeric) / 100)::decimal(12,2) AS stock_value,
       (coalesce(snapshot->>'budget', (snapshot->'summary')->>'budget')::numeric / 100)::decimal(12,2) AS budget_new_stock
FROM retail_day_closes;

CREATE VIEW retail_product_prices AS
SELECT p.id, p.name, p.category, p.unit, s.cost_price AS current_cost_price,
       (SELECT price FROM retail_entries WHERE product_id = p.id AND kind = 'sale'
        ORDER BY day DESC, sequence DESC LIMIT 1) AS current_sale_price,
       p.created_at
FROM retail_products p LEFT JOIN retail_stock s ON s.product_id = p.id;
