CREATE TABLE retail_products (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  unit text NOT NULL,
  minimum_quantity bigint NOT NULL CHECK (minimum_quantity >= 0)
);
CREATE UNIQUE INDEX retail_products_name_unit ON retail_products (lower(name), unit);

CREATE TABLE retail_entries (
  sequence bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('receipt', 'sale', 'damage', 'expense')),
  day date NOT NULL,
  product_id uuid REFERENCES retail_products(id),
  quantity bigint NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  price bigint NOT NULL DEFAULT 0 CHECK (price >= 0),
  discount bigint NOT NULL DEFAULT 0 CHECK (discount >= 0),
  category text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  photo text,
  amount bigint NOT NULL DEFAULT 0 CHECK (amount >= 0),
  cost bigint NOT NULL DEFAULT 0 CHECK (cost >= 0),
  stock_quantity bigint NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  stock_value bigint NOT NULL DEFAULT 0 CHECK (stock_value >= 0),
  version integer NOT NULL DEFAULT 1,
  CHECK ((kind = 'expense' AND product_id IS NULL AND quantity = 0) OR
         (kind <> 'expense' AND product_id IS NOT NULL AND quantity > 0)),
  CHECK (kind = 'damage' OR photo IS NULL)
);
CREATE INDEX retail_entries_day ON retail_entries (day, sequence);
CREATE INDEX retail_entries_product ON retail_entries (product_id, day, sequence);

CREATE TABLE retail_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  budget_percent integer NOT NULL DEFAULT 20 CHECK (budget_percent BETWEEN 0 AND 100),
  margin_target integer NOT NULL DEFAULT 30 CHECK (margin_target BETWEEN 0 AND 100),
  idle_days integer NOT NULL DEFAULT 30 CHECK (idle_days BETWEEN 1 AND 365)
);
INSERT INTO retail_settings (id) VALUES (1);

CREATE TABLE retail_day_closes (
  day date PRIMARY KEY,
  snapshot jsonb NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE retail_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE retail_requests (
  id uuid PRIMARY KEY,
  actor text NOT NULL,
  payload_hash text NOT NULL
);
