-- 016: "Sabahkı Mağaza Sifarişi" — axşam menyusu.
-- Adminlər hədəf tarix (adətən sabah) üçün məhsul + variant + miqdar
-- planlaşdırır; qəbul olunanda inventory_logs-a PURCHASE yazılır və
-- məhsul "Bu Gün Gələnlər" (newarrival) statusuna keçir.

create table if not exists store_order_plans (
  id uuid primary key default gen_random_uuid(),
  plan_date date not null,
  product_id uuid not null references products(id) on delete cascade,
  variant_id uuid not null references product_variants(id) on delete cascade,
  quantity integer not null check (quantity between 1 and 100000),
  unit_cost numeric(10,2),
  note text,
  status varchar(16) not null default 'PLANNED',
  received_at timestamptz,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists store_order_plan_date_idx on store_order_plans(plan_date);
create index if not exists store_order_plan_status_idx on store_order_plans(status);
create index if not exists store_order_plan_product_idx on store_order_plans(product_id);
