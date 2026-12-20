BEGIN;

DO $$
BEGIN
  CREATE TYPE basket_type AS ENUM ('gence', 'gedebey', 'sheki', 'lenkaran', 'ramazan', 'custom');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS basket_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  slug varchar(255) NOT NULL UNIQUE,
  description text,
  type basket_type NOT NULL,
  base_price numeric(10, 2) NOT NULL,
  suggested_price numeric(10, 2),
  margin_percent integer DEFAULT 30,
  is_public boolean DEFAULT true,
  category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  image text,
  tags text[],
  config jsonb NOT NULL,
  display_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS basket_templates_type_idx ON basket_templates (type);
CREATE INDEX IF NOT EXISTS basket_templates_category_idx ON basket_templates (category_id);
CREATE INDEX IF NOT EXISTS basket_templates_is_active_idx ON basket_templates (is_active);
CREATE INDEX IF NOT EXISTS basket_templates_display_order_idx ON basket_templates (display_order);

COMMIT;
