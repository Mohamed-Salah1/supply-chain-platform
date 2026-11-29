-- Snowflake schema (dimensions + fact) built from the staging table order_items.
-- order_items plays the role of stg_dataco. rebuild_snowflake() refills every dimension and the fact table;
-- the app reads the flat view vw_order_items_flat. Idempotent.

alter table order_items add column if not exists category_id   integer;
alter table order_items add column if not exists department_id integer;

create table if not exists dim_date (
  date_key int primary key, full_date date not null unique, year smallint, quarter smallint, month smallint,
  month_name text, day smallint, day_name text, is_weekend boolean);
create table if not exists dim_payment_type    (payment_type_key    int generated always as identity primary key, payment_type    text not null unique);
create table if not exists dim_delivery_status (delivery_status_key int generated always as identity primary key, delivery_status text not null unique);
create table if not exists dim_shipping_mode   (shipping_mode_key   int generated always as identity primary key, shipping_mode   text not null unique);
create table if not exists dim_order_status    (order_status_key    int generated always as identity primary key, order_status    text not null unique);
create table if not exists dim_customer_segment(segment_key         int generated always as identity primary key, segment_name    text not null unique);

-- Department > Category > Product
create table if not exists dim_department (department_key int generated always as identity primary key, department_id int, department_name text not null unique);
create table if not exists dim_category (category_key int generated always as identity primary key, category_id int, category_name text not null,
  department_key int not null references dim_department(department_key), unique (category_name, department_key));
create table if not exists dim_product (product_key int generated always as identity primary key, product_name text not null, product_price numeric(12,2) not null default 0,
  category_key int not null references dim_category(category_key), unique (product_name, product_price, category_key));

-- Customer: Country > State > City > Customer
create table if not exists dim_customer_country (country_key int generated always as identity primary key, country_name text not null unique);
create table if not exists dim_customer_state (state_key int generated always as identity primary key, state_name text not null,
  country_key int not null references dim_customer_country(country_key), unique (state_name, country_key));
create table if not exists dim_customer_city (city_key int generated always as identity primary key, city_name text not null,
  state_key int not null references dim_customer_state(state_key), unique (city_name, state_key));
create table if not exists dim_customer (customer_key int generated always as identity primary key, customer_id bigint not null unique,
  segment_key int not null references dim_customer_segment(segment_key), city_key int not null references dim_customer_city(city_key));

-- Order location: Market > Region > Country > State > City
create table if not exists dim_market (market_key int generated always as identity primary key, market_name text not null unique);
create table if not exists dim_region (region_key int generated always as identity primary key, region_name text not null,
  market_key int not null references dim_market(market_key), unique (region_name, market_key));
create table if not exists dim_order_country (country_key int generated always as identity primary key, country_name text not null,
  region_key int not null references dim_region(region_key), unique (country_name, region_key));
create table if not exists dim_order_state (state_key int generated always as identity primary key, state_name text not null,
  country_key int not null references dim_order_country(country_key), unique (state_name, country_key));
create table if not exists dim_order_city (city_key int generated always as identity primary key, city_name text not null,
  state_key int not null references dim_order_state(state_key), unique (city_name, state_key));

create table if not exists fact_order_items (
  order_item_id bigint primary key, order_id bigint not null,
  customer_key int not null references dim_customer(customer_key),
  product_key int not null references dim_product(product_key),
  order_city_key int not null references dim_order_city(city_key),
  order_date_key int not null references dim_date(date_key),
  shipping_date_key int references dim_date(date_key),
  shipping_mode_key int not null references dim_shipping_mode(shipping_mode_key),
  delivery_status_key int not null references dim_delivery_status(delivery_status_key),
  order_status_key int not null references dim_order_status(order_status_key),
  payment_type_key int not null references dim_payment_type(payment_type_key),
  days_shipping_real int, days_shipping_scheduled int, delay_days int, late_delivery_risk smallint, quantity int,
  discount_rate numeric(8,4), sales numeric(14,4), order_item_total numeric(14,4), benefit_per_order numeric(14,4), profit_ratio numeric(10,4),
  pred_late smallint, pred_days real, pred_benefit real);   -- ML model outputs (extra columns, not in the SQL Server model)
create index if not exists ix_fact_customer  on fact_order_items(customer_key);
create index if not exists ix_fact_product   on fact_order_items(product_key);
create index if not exists ix_fact_city      on fact_order_items(order_city_key);
create index if not exists ix_fact_orderdate on fact_order_items(order_date_key);
create index if not exists ix_fact_shipdate  on fact_order_items(shipping_date_key);

create or replace function rebuild_snowflake() returns int language plpgsql as $fn$
declare n int;
begin
  truncate fact_order_items, dim_customer, dim_customer_city, dim_customer_state, dim_customer_country, dim_customer_segment,
    dim_product, dim_category, dim_department, dim_order_city, dim_order_state, dim_order_country, dim_region, dim_market,
    dim_payment_type, dim_delivery_status, dim_shipping_mode, dim_order_status, dim_date restart identity;

  insert into dim_date
  select to_char(d,'YYYYMMDD')::int, d::date, extract(year from d), extract(quarter from d), extract(month from d), trim(to_char(d,'FMMonth')),
         extract(day from d), trim(to_char(d,'FMDay')), extract(isodow from d) in (6,7)
  from generate_series((select least(min(order_date), min(shipping_date)) from order_items), (select greatest(max(order_date), max(shipping_date)) from order_items), interval '1 day') d;

  insert into dim_payment_type(payment_type)       select distinct payment_type from order_items;
  insert into dim_delivery_status(delivery_status) select distinct delivery_status from order_items;
  insert into dim_shipping_mode(shipping_mode)     select distinct shipping_mode from order_items;
  insert into dim_order_status(order_status)       select distinct order_status from order_items;
  insert into dim_customer_segment(segment_name)   select distinct customer_segment from order_items;

  insert into dim_department(department_id, department_name) select max(department_id), department_name from order_items group by department_name;
  insert into dim_category(category_id, category_name, department_key)
    select max(s.category_id), s.category_name, d.department_key from order_items s join dim_department d on d.department_name = s.department_name group by s.category_name, d.department_key;
  insert into dim_product(product_name, product_price, category_key)
    select distinct s.product_name, coalesce(round(s.product_price::numeric, 2), 0), c.category_key
    from order_items s join dim_department d on d.department_name = s.department_name
    join dim_category c on c.category_name = s.category_name and c.department_key = d.department_key;

  insert into dim_customer_country(country_name) select distinct coalesce(customer_country, 'UNKNOWN') from order_items;
  insert into dim_customer_state(state_name, country_key)
    select distinct coalesce(s.customer_state, 'UNKNOWN'), co.country_key from order_items s join dim_customer_country co on co.country_name = coalesce(s.customer_country, 'UNKNOWN');
  -- customer city is not in the staging table: one placeholder city per state keeps the hierarchy complete
  insert into dim_customer_city(city_name, state_key) select 'UNKNOWN', state_key from dim_customer_state;
  insert into dim_customer(customer_id, segment_key, city_key)
    select c.customer_id, sg.segment_key, ci.city_key
    from (select distinct on (customer_id) customer_id, customer_segment, coalesce(customer_state,'UNKNOWN') st, coalesce(customer_country,'UNKNOWN') co
          from order_items order by customer_id, order_item_id) c
    join dim_customer_segment sg on sg.segment_name = c.customer_segment
    join dim_customer_country cc on cc.country_name = c.co
    join dim_customer_state cs on cs.state_name = c.st and cs.country_key = cc.country_key
    join dim_customer_city ci on ci.state_key = cs.state_key;

  insert into dim_market(market_name) select distinct market from order_items;
  insert into dim_region(region_name, market_key) select distinct s.order_region, m.market_key from order_items s join dim_market m on m.market_name = s.market;
  insert into dim_order_country(country_name, region_key)
    select distinct s.order_country, r.region_key from order_items s join dim_market m on m.market_name = s.market join dim_region r on r.region_name = s.order_region and r.market_key = m.market_key;
  insert into dim_order_state(state_name, country_key)
    select distinct coalesce(s.order_state,'UNKNOWN'), oc.country_key from order_items s join dim_market m on m.market_name = s.market
    join dim_region r on r.region_name = s.order_region and r.market_key = m.market_key
    join dim_order_country oc on oc.country_name = s.order_country and oc.region_key = r.region_key;
  insert into dim_order_city(city_name, state_key)
    select distinct coalesce(s.order_city,'UNKNOWN'), os.state_key from order_items s join dim_market m on m.market_name = s.market
    join dim_region r on r.region_name = s.order_region and r.market_key = m.market_key
    join dim_order_country oc on oc.country_name = s.order_country and oc.region_key = r.region_key
    join dim_order_state os on os.state_name = coalesce(s.order_state,'UNKNOWN') and os.country_key = oc.country_key;

  insert into fact_order_items
  select s.order_item_id, s.order_id, cu.customer_key, p.product_key, oci.city_key,
         to_char(s.order_date,'YYYYMMDD')::int, case when s.shipping_date is null then null else to_char(s.shipping_date,'YYYYMMDD')::int end,
         sm.shipping_mode_key, ds.delivery_status_key, os.order_status_key, pt.payment_type_key,
         s.days_shipping_real, s.days_shipping_scheduled, s.days_shipping_real - s.days_shipping_scheduled, s.late_delivery_risk, s.quantity,
         s.discount_rate, s.sales, s.order_item_total, s.benefit_per_order, s.profit_ratio, s.pred_late, s.pred_days, s.pred_benefit
  from order_items s
  join dim_customer cu on cu.customer_id = s.customer_id
  join dim_department d on d.department_name = s.department_name
  join dim_category ca on ca.category_name = s.category_name and ca.department_key = d.department_key
  join dim_product p on p.product_name = s.product_name and p.category_key = ca.category_key and p.product_price = coalesce(round(s.product_price::numeric, 2), 0)
  join dim_market m on m.market_name = s.market
  join dim_region r on r.region_name = s.order_region and r.market_key = m.market_key
  join dim_order_country oc on oc.country_name = s.order_country and oc.region_key = r.region_key
  join dim_order_state ost on ost.state_name = coalesce(s.order_state,'UNKNOWN') and ost.country_key = oc.country_key
  join dim_order_city oci on oci.city_name = coalesce(s.order_city,'UNKNOWN') and oci.state_key = ost.state_key
  join dim_shipping_mode sm on sm.shipping_mode = s.shipping_mode
  join dim_delivery_status ds on ds.delivery_status = s.delivery_status
  join dim_order_status os on os.order_status = s.order_status
  join dim_payment_type pt on pt.payment_type = s.payment_type;
  get diagnostics n = row_count;
  refresh materialized view mv_order_items;   -- keep the analytics table in sync
  return n;
end $fn$;

-- Flat view with the same column names as the staging table: this is what the web app reads.
create or replace view vw_order_items_flat with (security_invoker = true) as
select f.order_item_id, f.order_id, cu.customer_id, od.full_date as order_date, sd.full_date as shipping_date,
       pt.payment_type, ds.delivery_status, os.order_status, sm.shipping_mode,
       m.market_name as market, r.region_name as order_region, oc.country_name as order_country, ost.state_name as order_state, oci.city_name as order_city,
       sg.segment_name as customer_segment, cst.state_name as customer_state, cco.country_name as customer_country,
       d.department_name, ca.category_name, p.product_name, p.product_price::float8 as product_price,
       f.days_shipping_real, f.days_shipping_scheduled, f.late_delivery_risk, f.quantity,
       f.sales::float8 as sales, f.order_item_total::float8 as order_item_total, f.benefit_per_order::float8 as benefit_per_order,
       f.discount_rate::float8 as discount_rate, f.profit_ratio::float8 as profit_ratio, f.pred_late, f.pred_days, f.pred_benefit
from fact_order_items f
join dim_customer cu on cu.customer_key = f.customer_key
join dim_customer_segment sg on sg.segment_key = cu.segment_key
join dim_customer_city cci on cci.city_key = cu.city_key
join dim_customer_state cst on cst.state_key = cci.state_key
join dim_customer_country cco on cco.country_key = cst.country_key
join dim_product p on p.product_key = f.product_key
join dim_category ca on ca.category_key = p.category_key
join dim_department d on d.department_key = ca.department_key
join dim_order_city oci on oci.city_key = f.order_city_key
join dim_order_state ost on ost.state_key = oci.state_key
join dim_order_country oc on oc.country_key = ost.country_key
join dim_region r on r.region_key = oc.region_key
join dim_market m on m.market_key = r.market_key
join dim_date od on od.date_key = f.order_date_key
left join dim_date sd on sd.date_key = f.shipping_date_key
join dim_shipping_mode sm on sm.shipping_mode_key = f.shipping_mode_key
join dim_delivery_status ds on ds.delivery_status_key = f.delivery_status_key
join dim_order_status os on os.order_status_key = f.order_status_key
join dim_payment_type pt on pt.payment_type_key = f.payment_type_key;

-- Analytics table: the flat view materialised once, plus precomputed time keys. The API aggregates over this
-- (one table scan, no 17-way join per request). rebuild_snowflake() refreshes it after every import.
create materialized view if not exists mv_order_items as
select v.*,
       extract(year from v.order_date)::int as yr,
       extract(month from v.order_date)::int as mo,
       extract(quarter from v.order_date)::int as qtr,
       (extract(year from v.order_date)::int * 12 + extract(month from v.order_date)::int - 1) as ym,   -- absolute month index
       (extract(isodow from v.order_date)::int - 1) as wd                                                 -- Monday = 0
from vw_order_items_flat v;
create unique index if not exists ux_mv_item     on mv_order_items (order_item_id);
create index if not exists ix_mv_yr       on mv_order_items (yr);
create index if not exists ix_mv_market   on mv_order_items (market);
create index if not exists ix_mv_country  on mv_order_items (order_country);
create index if not exists ix_mv_dept     on mv_order_items (department_name);
create index if not exists ix_mv_cat      on mv_order_items (category_name);
create index if not exists ix_mv_segment  on mv_order_items (customer_segment);
create index if not exists ix_mv_mode     on mv_order_items (shipping_mode);
create index if not exists ix_mv_customer on mv_order_items (customer_id);

-- Security: same as the other tables (RLS on, no policies, no access for Supabase's public roles).
do $$
declare t text;
begin
  foreach t in array array['dim_date','dim_payment_type','dim_delivery_status','dim_shipping_mode','dim_order_status','dim_customer_segment','dim_department','dim_category','dim_product',
    'dim_customer_country','dim_customer_state','dim_customer_city','dim_customer','dim_market','dim_region','dim_order_country','dim_order_state','dim_order_city','fact_order_items']
  loop
    execute format('alter table %I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on %I from anon', t); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on %I from authenticated', t); end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on vw_order_items_flat from anon; revoke all on mv_order_items from anon; revoke execute on function rebuild_snowflake() from anon, public;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on vw_order_items_flat from authenticated; revoke all on mv_order_items from authenticated; revoke execute on function rebuild_snowflake() from authenticated;
  end if;
end $$;
