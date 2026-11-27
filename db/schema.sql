-- Supply Chain Analytics: database schema (PostgreSQL / Supabase)
-- Idempotent: safe to run many times. The server runs it automatically on start (npm run db:migrate does the same).
-- You can also paste this file into Supabase -> SQL Editor.

create table if not exists app_users (
  id             serial primary key,
  name           text        not null,
  email          text        not null unique,
  role           text        not null default 'viewer',
  title          text        not null default '',
  active         boolean     not null default true,
  password_hash  text        not null,
  pages          jsonb       not null default '[]',
  can_export     boolean     not null default false,
  scope          jsonb       not null default '{}',   -- row-level security rules (markets, regions, ...)
  token_version  integer     not null default 0,      -- bump to sign the user out everywhere
  created_at     timestamptz not null default now(),
  last_login     timestamptz
);

create table if not exists audit_log (
  id       bigserial primary key,
  t        timestamptz not null default now(),
  type     text        not null,
  user_id  integer,
  email    text,
  ip       text,
  detail   jsonb       not null default '{}'
);
create index if not exists ix_audit_t    on audit_log (t desc);
create index if not exists ix_audit_type on audit_log (type);

create table if not exists data_imports (
  id          serial primary key,
  created_at  timestamptz not null default now(),
  user_email  text,
  kind        text        not null,          -- orders | predictions | seed
  mode        text        not null,          -- upsert | replace
  filename    text,
  rows_read   integer     not null default 0,
  inserted    integer     not null default 0,
  updated     integer     not null default 0,
  skipped     integer     not null default 0,
  status      text        not null default 'ok',
  errors      jsonb       not null default '[]'
);

-- One row per order item (the grain of the Power BI fact table). Dimensions stay as plain text:
-- the API loads them into memory dictionary-encoded, so no joins are needed at query time.
create table if not exists order_items (
  order_item_id            bigint primary key,
  order_id                 bigint      not null,
  customer_id              bigint      not null,
  order_date               date        not null,
  shipping_date            date,
  payment_type             text        not null,
  delivery_status          text        not null,
  order_status             text        not null,
  shipping_mode            text        not null,
  market                   text        not null,
  order_region             text        not null,
  order_country            text        not null,
  order_state              text,
  order_city               text,
  customer_segment         text        not null,
  customer_state           text,
  customer_country         text,
  department_name          text        not null,
  category_name            text        not null,
  product_name             text        not null,
  product_price            double precision,
  days_shipping_real       integer     not null,
  days_shipping_scheduled  integer     not null,
  late_delivery_risk       smallint    not null,
  quantity                 integer     not null,
  sales                    double precision not null,
  order_item_total         double precision not null,
  benefit_per_order        double precision not null,
  discount_rate            double precision not null,   -- fraction, 0.04 = 4%
  profit_ratio             double precision,
  pred_late                smallint,                    -- model outputs (optional)
  pred_days                real,
  pred_benefit             real,
  import_id                integer,
  imported_at              timestamptz not null default now()
);
create index if not exists ix_oi_date   on order_items (order_date);
create index if not exists ix_oi_market on order_items (market);
create index if not exists ix_oi_order  on order_items (order_id);

-- Security: the API connects with the server credentials. Turning on RLS with no policies means Supabase's public
-- REST API (anon / authenticated keys) can NOT read or write these tables.
alter table app_users    enable row level security;
alter table audit_log    enable row level security;
alter table data_imports enable row level security;
alter table order_items  enable row level security;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on app_users, audit_log, data_imports, order_items from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on app_users, audit_log, data_imports, order_items from authenticated;
  end if;
end $$;
