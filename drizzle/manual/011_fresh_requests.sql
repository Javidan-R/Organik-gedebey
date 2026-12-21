-- 011: Gələcək məhsul üçün pulsuz "istək sifarişi" (request) cədvəli.
-- Müştəri kampaniya açılmadan əvvəl də gələcək məhsul üçün real sifariş niyyəti
-- qoya bilir; admin statusu izləyir (NEW → IN_PROGRESS → CONVERTED/DECLINED).

create table if not exists fresh_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  variant_id uuid references product_variants(id) on delete set null,
  quantity integer not null default 1 check (quantity between 1 and 100),
  note text,
  status varchar(16) not null default 'NEW',
  admin_note text,
  handled_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists fresh_request_user_idx on fresh_requests(user_id);
create index if not exists fresh_request_status_idx on fresh_requests(status);
create index if not exists fresh_request_product_idx on fresh_requests(product_id);

-- Eyni istifadəçi + məhsul + variant üçün yalnız bir AÇIQ sorğu (NEW/IN_PROGRESS).
-- Bağlı sorğular (CONVERTED/DECLINED) yeni sorğuya mane olmur.
create unique index if not exists fresh_request_open_uq
  on fresh_requests (user_id, product_id, coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status in ('NEW', 'IN_PROGRESS');
