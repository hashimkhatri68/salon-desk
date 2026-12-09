-- =====================================================================
-- Salon & Barber Shop Management - v1 schema
--
-- Design rules
--  * Every row belongs to a business (tenant). Multi-branch / SaaS later
--    only needs a branch_id column + RLS tweak, not a redesign.
--  * Money ledger tables (sales, sale_items, payments, adjustments,
--    day_closings, audit_log) are APPEND-ONLY. Triggers reject UPDATE and
--    DELETE for every role. Corrections are new adjustment rows.
--  * Clients never write tables directly. All writes go through
--    SECURITY DEFINER functions that check the caller's role.
--  * Client-generated UUIDs are idempotency keys: re-sending the same
--    sale/payment (retry, offline sync, two taps) never duplicates it.
-- =====================================================================


-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
create type public.app_role as enum ('owner', 'cashier', 'barber');
create type public.payment_method as enum ('cash', 'card', 'bank_transfer', 'digital_wallet', 'other');
create type public.payment_kind as enum ('payment', 'refund');
create type public.adjustment_type as enum ('cancel', 'refund', 'correction', 'reassign');

-- ---------------------------------------------------------------------
-- Tenancy and people
-- ---------------------------------------------------------------------
create table public.businesses (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(trim(name)) > 0),
  shop_code     text not null unique check (shop_code ~ '^[A-Z0-9]{4,10}$'),
  currency      text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  timezone      text not null default 'UTC',
  -- alert the owner when |cash variance| exceeds this at closing
  variance_alert_threshold numeric(12,2) not null default 0 check (variance_alert_threshold >= 0),
  ref_seq       bigint not null default 0,
  created_at    timestamptz not null default now()
);

create table public.employees (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses(id),
  user_id       uuid unique,                     -- auth.users.id (null until account exists)
  name          text not null check (length(trim(name)) > 0),
  username      text,                            -- staff login name (lowercase), null for owner
  role          public.app_role not null,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  unique (business_id, username)
);
create index employees_business_idx on public.employees(business_id);

create table public.services (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses(id),
  name          text not null check (length(trim(name)) > 0),
  price         numeric(12,2) not null check (price >= 0),
  active        boolean not null default true,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index services_business_idx on public.services(business_id);

-- ---------------------------------------------------------------------
-- Ledger
-- ---------------------------------------------------------------------
create table public.sales (
  id                uuid primary key,             -- generated on the device: idempotency key
  business_id       uuid not null references public.businesses(id),
  ref_no            bigint not null,              -- human reference, unique per business
  business_date     date not null,                -- shop-local trading day
  employee_id       uuid not null references public.employees(id),  -- who performed the service
  created_by        uuid not null references public.employees(id),  -- who keyed it in
  discount          numeric(12,2) not null default 0 check (discount >= 0),
  customer_count    int not null default 1 check (customer_count >= 1),
  note              text,
  device_id         text,
  client_created_at timestamptz,
  after_close       boolean not null default false, -- arrived after its day was closed
  created_at        timestamptz not null default now(),
  unique (business_id, ref_no)
);
create index sales_business_date_idx on public.sales(business_id, business_date);
create index sales_employee_idx on public.sales(employee_id, business_date);

create table public.sale_items (
  id            uuid primary key default gen_random_uuid(),
  sale_id       uuid not null references public.sales(id),
  business_id   uuid not null references public.businesses(id),
  service_id    uuid references public.services(id),
  service_name  text not null,                  -- snapshot: renaming a service never rewrites history
  unit_price    numeric(12,2) not null check (unit_price >= 0),
  quantity      int not null default 1 check (quantity >= 1),
  line_total    numeric(12,2) generated always as (unit_price * quantity) stored,
  created_at    timestamptz not null default clock_timestamp()  -- keeps line order within one bill
);
create index sale_items_sale_idx on public.sale_items(sale_id);
create index sale_items_business_idx on public.sale_items(business_id);

create table public.payments (
  id                uuid primary key,             -- generated on the device: idempotency key
  business_id       uuid not null references public.businesses(id),
  sale_id           uuid not null references public.sales(id),
  kind              public.payment_kind not null default 'payment',
  method            public.payment_method not null,
  amount            numeric(12,2) not null check (amount > 0),  -- always positive; kind gives direction
  business_date     date not null,                -- day the money moved (collections != sales)
  received_by       uuid not null references public.employees(id),
  device_id         text,
  client_created_at timestamptz,
  after_close       boolean not null default false,
  created_at        timestamptz not null default now()
);
create index payments_business_date_idx on public.payments(business_id, business_date);
create index payments_sale_idx on public.payments(sale_id);

create table public.adjustments (
  id            uuid primary key,
  business_id   uuid not null references public.businesses(id),
  sale_id       uuid not null references public.sales(id),
  type          public.adjustment_type not null,
  amount_delta  numeric(12,2) not null default 0, -- change to the sale's net value
  reason        text not null check (length(trim(reason)) >= 3),
  payload       jsonb not null default '{}'::jsonb,
  business_date date not null,
  created_by    uuid not null references public.employees(id),
  created_at    timestamptz not null default now()
);
create index adjustments_sale_idx on public.adjustments(sale_id);
create index adjustments_business_date_idx on public.adjustments(business_id, business_date);

create table public.day_closings (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses(id),
  business_date   date not null,
  opening_float   numeric(12,2) not null default 0,
  expected_cash   numeric(12,2) not null,
  actual_cash     numeric(12,2) not null,
  variance        numeric(12,2) not null,
  totals          jsonb not null,                 -- full snapshot of the day at closing time
  notes           text,
  closed_by       uuid not null references public.employees(id),
  closed_at       timestamptz not null default now(),
  unique (business_id, business_date)
);

create table public.audit_log (
  id            bigserial primary key,
  business_id   uuid not null references public.businesses(id),
  actor_id      uuid references public.employees(id),
  action        text not null,
  entity        text not null,
  entity_id     text,
  details       jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
create index audit_log_business_idx on public.audit_log(business_id, created_at desc);

-- Owner alerts (in-app feed now; push delivery can read the same table later)
create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses(id),
  kind          text not null,  -- refund | cancel | correction | variance | day_closed
  title         text not null,
  body          text,
  ref_id        text,
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);
create index notifications_business_idx on public.notifications(business_id, created_at desc);

-- ---------------------------------------------------------------------
-- Append-only enforcement
-- ---------------------------------------------------------------------
create or replace function public.reject_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'Table % is append-only. Record an adjustment instead.', tg_table_name
    using errcode = 'P0001';
end $$;

do $$
declare t text;
begin
  foreach t in array array['sales','sale_items','payments','adjustments','day_closings','audit_log'] loop
    execute format('create trigger %1$s_append_only before update or delete on public.%1$s
                    for each row execute function public.reject_mutation()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.current_employee() returns public.employees
language sql stable security definer set search_path = public as $$
  select e.* from public.employees e
  where e.user_id = auth.uid() and e.active
  limit 1
$$;

create or replace function public.my_business_id() returns uuid
language sql stable security definer set search_path = public as $$
  select business_id from public.employees where user_id = auth.uid() and active limit 1
$$;

create or replace function public.my_role() returns public.app_role
language sql stable security definer set search_path = public as $$
  select role from public.employees where user_id = auth.uid() and active limit 1
$$;

create or replace function public.my_employee_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.employees where user_id = auth.uid() and active limit 1
$$;

-- Trading day for a timestamp in the shop's timezone.
create or replace function public.business_day(p_business uuid, p_at timestamptz)
returns date language sql stable set search_path = public as $$
  select (p_at at time zone b.timezone)::date from public.businesses b where b.id = p_business
$$;

-- Device clocks are trusted only within a window, so an offline entry keeps
-- its real day but nobody can back-date or future-date a transaction.
create or replace function public.effective_time(p_client timestamptz)
returns timestamptz language sql stable as $$
  select case
    when p_client is null then now()
    when p_client > now() + interval '5 minutes' then now()
    when p_client < now() - interval '3 days' then now()
    else p_client
  end
$$;

create or replace function public.is_day_closed(p_business uuid, p_date date)
returns boolean language sql stable set search_path = public as $$
  select exists(select 1 from public.day_closings where business_id = p_business and business_date = p_date)
$$;

create or replace function public.write_audit(p_business uuid, p_actor uuid, p_action text,
  p_entity text, p_entity_id text, p_details jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_log(business_id, actor_id, action, entity, entity_id, details)
  values (p_business, p_actor, p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb))
$$;

create or replace function public.require_employee(p_roles public.app_role[] default null)
returns public.employees language plpgsql stable security definer set search_path = public as $$
declare me public.employees;
begin
  me := public.current_employee();
  if me.id is null then
    raise exception 'Not signed in to an active staff account' using errcode = '28000';
  end if;
  if p_roles is not null and not (me.role = any(p_roles)) then
    raise exception 'Your role (%) is not allowed to do this', me.role using errcode = '42501';
  end if;
  return me;
end $$;

-- True when a sale was re-credited to the caller (definer: avoids RLS recursion
-- between sales and adjustments policies).
create or replace function public.reassigned_to_me(p_sale uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select (payload->>'to_employee_id')::uuid = public.my_employee_id()
    from public.adjustments where sale_id = p_sale and type = 'reassign'
    order by created_at desc limit 1), false)
$$;

-- ---------------------------------------------------------------------
-- Per-sale ledger view: the single definition of every sale's numbers.
-- security_invoker so the caller's RLS applies.
-- ---------------------------------------------------------------------
create or replace view public.sale_ledger with (security_invoker = true) as
with items as (
  select sale_id, sum(line_total) as gross, sum(quantity) as service_count,
         string_agg(service_name, ', ' order by created_at, service_name) as services
  from public.sale_items group by sale_id
), pays as (
  select sale_id,
         coalesce(sum(amount) filter (where kind = 'payment'), 0) as paid,
         coalesce(sum(amount) filter (where kind = 'refund'), 0) as refunded,
         string_agg(distinct method::text, ',') as methods
  from public.payments group by sale_id
), adj as (
  select sale_id,
         bool_or(type = 'cancel') as cancelled,
         coalesce(sum(amount_delta) filter (where type = 'refund'), 0) as refund_delta,
         coalesce(sum(amount_delta) filter (where type = 'correction'), 0) as correction_delta,
         count(*) as adjustment_count
  from public.adjustments group by sale_id
), reassigned as (
  select distinct on (sale_id) sale_id, (payload->>'to_employee_id')::uuid as employee_id
  from public.adjustments where type = 'reassign'
  order by sale_id, created_at desc
)
select
  s.id, s.business_id, s.ref_no, s.business_date, s.created_at, s.after_close,
  coalesce(r.employee_id, s.employee_id) as employee_id,
  s.created_by, s.customer_count, s.note,
  coalesce(i.services, '') as services,
  coalesce(i.service_count, 0)::int as service_count,
  coalesce(i.gross, 0)::numeric(12,2) as gross,
  s.discount,
  coalesce(a.correction_delta, 0)::numeric(12,2) as corrections,
  -- refunds reduce net sales; a cancelled sale is worth zero
  case when coalesce(a.cancelled, false) then 0
       else greatest(coalesce(i.gross, 0) - s.discount + coalesce(a.correction_delta, 0) + coalesce(a.refund_delta, 0), 0)
  end::numeric(12,2) as net,
  coalesce(p.paid, 0)::numeric(12,2) as paid,
  coalesce(p.refunded, 0)::numeric(12,2) as refunded,
  coalesce(p.methods, '') as methods,
  coalesce(a.cancelled, false) as cancelled,
  coalesce(a.adjustment_count, 0)::int as adjustment_count,
  -- money still owed by the customer (0 if over-paid or cancelled)
  case when coalesce(a.cancelled, false) then 0
       else greatest(
         greatest(coalesce(i.gross, 0) - s.discount + coalesce(a.correction_delta, 0) + coalesce(a.refund_delta, 0), 0)
         - (coalesce(p.paid, 0) - coalesce(p.refunded, 0)), 0)
  end::numeric(12,2) as balance_due,
  case
    when coalesce(a.cancelled, false) then 'cancelled'
    when coalesce(p.refunded, 0) > 0 then 'refunded'
    when coalesce(p.paid, 0) - coalesce(p.refunded, 0) >=
         greatest(coalesce(i.gross, 0) - s.discount + coalesce(a.correction_delta, 0) + coalesce(a.refund_delta, 0), 0)
      then 'paid'
    when coalesce(p.paid, 0) > 0 then 'partial'
    else 'unpaid'
  end as status
from public.sales s
left join items i on i.sale_id = s.id
left join pays p on p.sale_id = s.id
left join adj a on a.sale_id = s.id
left join reassigned r on r.sale_id = s.id;

-- ---------------------------------------------------------------------
-- Row level security (reads). There are no write policies: writes go
-- through the functions below only.
-- ---------------------------------------------------------------------
alter table public.businesses    enable row level security;
alter table public.employees     enable row level security;
alter table public.services      enable row level security;
alter table public.sales         enable row level security;
alter table public.sale_items    enable row level security;
alter table public.payments      enable row level security;
alter table public.adjustments   enable row level security;
alter table public.day_closings  enable row level security;
alter table public.audit_log     enable row level security;
alter table public.notifications enable row level security;

create policy businesses_read on public.businesses for select
  using (id = public.my_business_id());
create policy employees_read on public.employees for select
  using (business_id = public.my_business_id());
create policy services_read on public.services for select
  using (business_id = public.my_business_id());

-- Owner and cashier see every sale; a barber sees only their own.
create policy sales_read on public.sales for select using (
  business_id = public.my_business_id()
  and (public.my_role() in ('owner','cashier')
       or employee_id = public.my_employee_id()
       or created_by = public.my_employee_id()
       or public.reassigned_to_me(sales.id))
);
create policy sale_items_read on public.sale_items for select using (
  exists (select 1 from public.sales s where s.id = sale_items.sale_id)
);
create policy payments_read on public.payments for select using (
  exists (select 1 from public.sales s where s.id = payments.sale_id)
);
create policy adjustments_read on public.adjustments for select using (
  exists (select 1 from public.sales s where s.id = adjustments.sale_id)
);
create policy day_closings_read on public.day_closings for select using (
  business_id = public.my_business_id() and public.my_role() in ('owner','cashier')
);
create policy audit_log_read on public.audit_log for select using (
  business_id = public.my_business_id() and public.my_role() = 'owner'
);
create policy notifications_read on public.notifications for select using (
  business_id = public.my_business_id() and public.my_role() = 'owner'
);

revoke insert, update, delete on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant select on public.sale_ledger to authenticated;

-- ---------------------------------------------------------------------
-- Onboarding
-- ---------------------------------------------------------------------
create or replace function public.create_business(p_name text, p_owner_name text,
  p_currency text default 'USD', p_timezone text default 'UTC')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_business uuid;
  v_owner uuid;
  v_code text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from employees where user_id = auth.uid()) then
    raise exception 'This account already belongs to a shop';
  end if;
  perform now() at time zone p_timezone; -- validates the timezone name

  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from businesses where shop_code = v_code);
  end loop;

  insert into businesses(name, shop_code, currency, timezone)
  values (trim(p_name), v_code, upper(p_currency), p_timezone) returning id into v_business;

  insert into employees(business_id, user_id, name, role)
  values (v_business, auth.uid(), trim(p_owner_name), 'owner') returning id into v_owner;

  insert into services(business_id, name, price, sort_order) values
    (v_business, 'Regular Haircut', 0, 1), (v_business, 'Beard Trim', 0, 2),
    (v_business, 'Haircut + Beard', 0, 3), (v_business, 'Hair Wash', 0, 4),
    (v_business, 'Hair Colour', 0, 5), (v_business, 'Facial', 0, 6),
    (v_business, 'Shaving', 0, 7), (v_business, 'Other Service', 0, 8);

  perform write_audit(v_business, v_owner, 'business.create', 'business', v_business::text,
    jsonb_build_object('name', p_name, 'currency', p_currency, 'timezone', p_timezone));
  return v_business;
end $$;

create or replace function public.update_business(p_name text, p_currency text, p_timezone text,
  p_variance_alert_threshold numeric)
returns void language plpgsql security definer set search_path = public as $$
declare me employees := require_employee(array['owner']::app_role[]);
begin
  perform now() at time zone p_timezone;
  update businesses set name = trim(p_name), currency = upper(p_currency), timezone = p_timezone,
         variance_alert_threshold = coalesce(p_variance_alert_threshold, 0)
  where id = me.business_id;
  perform write_audit(me.business_id, me.id, 'business.update', 'business', me.business_id::text,
    jsonb_build_object('name', p_name, 'currency', p_currency, 'timezone', p_timezone,
                       'variance_alert_threshold', p_variance_alert_threshold));
end $$;

-- ---------------------------------------------------------------------
-- Services & pricing (owner). Price changes never touch past sales
-- because sale_items keep their own price snapshot.
-- ---------------------------------------------------------------------
create or replace function public.upsert_service(p_id uuid, p_name text, p_price numeric,
  p_active boolean default true, p_sort_order int default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me employees := require_employee(array['owner']::app_role[]);
  v_id uuid;
  v_old services;
begin
  if p_price is null or p_price < 0 then raise exception 'Price must be zero or more'; end if;
  if p_id is not null then
    select * into v_old from services where id = p_id and business_id = me.business_id;
  end if;
  if v_old.id is null then
    insert into services(id, business_id, name, price, active, sort_order)
    values (coalesce(p_id, gen_random_uuid()), me.business_id, trim(p_name), p_price, coalesce(p_active, true),
            coalesce(p_sort_order, (select coalesce(max(sort_order), 0) + 1 from services where business_id = me.business_id)))
    returning id into v_id;
  else
    update services set name = trim(p_name), price = p_price, active = coalesce(p_active, active),
           sort_order = coalesce(p_sort_order, sort_order), updated_at = now()
    where id = p_id returning id into v_id;
  end if;
  perform write_audit(me.business_id, me.id, case when v_old.id is null then 'service.create' else 'service.update' end,
    'service', v_id::text,
    jsonb_build_object('name', p_name, 'price', p_price, 'active', p_active,
                       'old_price', v_old.price, 'old_name', v_old.name));
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- Employees: owner-only metadata changes. Creating the login account
-- itself needs the service key and lives in the staff-admin edge
-- function, which then calls link_staff_account().
-- ---------------------------------------------------------------------
create or replace function public.set_employee_active(p_employee uuid, p_active boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me employees := require_employee(array['owner']::app_role[]);
begin
  if p_employee = me.id then raise exception 'You cannot deactivate yourself'; end if;
  update employees set active = p_active where id = p_employee and business_id = me.business_id;
  if not found then raise exception 'Employee not found'; end if;
  perform write_audit(me.business_id, me.id, case when p_active then 'employee.activate' else 'employee.deactivate' end,
    'employee', p_employee::text, '{}'::jsonb);
end $$;

create or replace function public.update_employee(p_employee uuid, p_name text, p_role public.app_role)
returns void language plpgsql security definer set search_path = public as $$
declare me employees := require_employee(array['owner']::app_role[]);
begin
  if p_role = 'owner' and p_employee <> me.id then raise exception 'Only one owner per shop in v1'; end if;
  if p_employee = me.id and p_role <> 'owner' then raise exception 'You cannot change your own role'; end if;
  update employees set name = trim(p_name), role = p_role where id = p_employee and business_id = me.business_id;
  if not found then raise exception 'Employee not found'; end if;
  perform write_audit(me.business_id, me.id, 'employee.update', 'employee', p_employee::text,
    jsonb_build_object('name', p_name, 'role', p_role));
end $$;

-- ---------------------------------------------------------------------
-- Sales (idempotent)
--
-- p_sale = {
--   id: uuid (device generated), employee_id: uuid, discount: number,
--   customer_count: int, note: text, device_id: text, client_created_at: iso,
--   items: [{service_id, service_name, unit_price, quantity}],
--   payments: [{id, method, amount}]   -- optional, pay now
-- }
-- ---------------------------------------------------------------------
create or replace function public.record_sale(p_sale jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me employees := require_employee();
  v_id uuid := (p_sale->>'id')::uuid;
  v_existing sales;
  v_employee employees;
  v_at timestamptz := effective_time((p_sale->>'client_created_at')::timestamptz);
  v_date date;
  v_ref bigint;
  v_gross numeric(12,2);
  v_discount numeric(12,2) := coalesce((p_sale->>'discount')::numeric, 0);
  v_item jsonb;
  v_pay jsonb;
  v_service services;
begin
  if v_id is null then raise exception 'Sale id is required'; end if;

  -- Idempotency: the same sale id is accepted once; repeats return the original.
  select * into v_existing from sales where id = v_id;
  if v_existing.id is not null then
    if v_existing.business_id <> me.business_id then raise exception 'Sale id conflict'; end if;
    return jsonb_build_object('id', v_existing.id, 'ref_no', v_existing.ref_no, 'duplicate', true);
  end if;

  if jsonb_typeof(p_sale->'items') <> 'array' or jsonb_array_length(p_sale->'items') = 0 then
    raise exception 'Add at least one service';
  end if;

  select * into v_employee from employees
  where id = coalesce((p_sale->>'employee_id')::uuid, me.id) and business_id = me.business_id;
  if v_employee.id is null then raise exception 'Employee not found'; end if;
  if me.role = 'barber' and v_employee.id <> me.id then
    raise exception 'Barbers can only record their own services';
  end if;

  v_date := business_day(me.business_id, v_at);

  -- Sequential reference number; the row lock serialises concurrent devices.
  update businesses set ref_seq = ref_seq + 1 where id = me.business_id returning ref_seq into v_ref;

  insert into sales(id, business_id, ref_no, business_date, employee_id, created_by, discount,
                    customer_count, note, device_id, client_created_at, after_close)
  values (v_id, me.business_id, v_ref, v_date, v_employee.id, me.id, v_discount,
          greatest(coalesce((p_sale->>'customer_count')::int, 1), 1),
          nullif(trim(p_sale->>'note'), ''), p_sale->>'device_id',
          (p_sale->>'client_created_at')::timestamptz, is_day_closed(me.business_id, v_date));

  for v_item in select * from jsonb_array_elements(p_sale->'items') loop
    v_service := null;
    if v_item->>'service_id' is not null then
      select * into v_service from services
      where id = (v_item->>'service_id')::uuid and business_id = me.business_id;
      if v_service.id is null then raise exception 'Unknown service'; end if;
    end if;
    -- Barbers charge list price; owner and cashier may override the price.
    insert into sale_items(sale_id, business_id, service_id, service_name, unit_price, quantity)
    values (v_id, me.business_id, v_service.id,
            coalesce(nullif(trim(v_item->>'service_name'), ''), v_service.name, 'Service'),
            case when me.role = 'barber' and v_service.id is not null and v_service.price > 0
                 then v_service.price
                 else coalesce((v_item->>'unit_price')::numeric, v_service.price, 0) end,
            greatest(coalesce((v_item->>'quantity')::int, 1), 1));
  end loop;

  select coalesce(sum(line_total), 0) into v_gross from sale_items where sale_id = v_id;
  if v_discount < 0 or v_discount > v_gross then
    raise exception 'Discount must be between 0 and the bill total';
  end if;

  perform write_audit(me.business_id, me.id, 'sale.create', 'sale', v_id::text,
    jsonb_build_object('ref_no', v_ref, 'gross', v_gross, 'discount', v_discount,
                       'employee_id', v_employee.id, 'items', p_sale->'items'));

  if jsonb_typeof(p_sale->'payments') = 'array' then
    for v_pay in select * from jsonb_array_elements(p_sale->'payments') loop
      perform record_payment(v_pay || jsonb_build_object('sale_id', v_id,
               'client_created_at', p_sale->>'client_created_at', 'device_id', p_sale->>'device_id'));
    end loop;
  end if;

  return jsonb_build_object('id', v_id, 'ref_no', v_ref, 'duplicate', false);
end $$;

-- p_payment = {id, sale_id, method, amount, client_created_at, device_id}
create or replace function public.record_payment(p_payment jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me employees := require_employee();
  v_id uuid := (p_payment->>'id')::uuid;
  v_sale sale_ledger;
  v_amount numeric(12,2) := (p_payment->>'amount')::numeric;
  v_at timestamptz := effective_time((p_payment->>'client_created_at')::timestamptz);
  v_date date;
begin
  if v_id is null then raise exception 'Payment id is required'; end if;
  if exists (select 1 from payments where id = v_id) then
    return jsonb_build_object('id', v_id, 'duplicate', true);
  end if;
  if v_amount is null or v_amount <= 0 then raise exception 'Amount must be more than zero'; end if;

  select * into v_sale from sale_ledger
  where id = (p_payment->>'sale_id')::uuid and business_id = me.business_id;
  if v_sale.id is null then raise exception 'Sale not found'; end if;
  if me.role = 'barber' and v_sale.employee_id <> me.id and v_sale.created_by <> me.id then
    raise exception 'Barbers can only take payment for their own sales';
  end if;
  if v_sale.cancelled then raise exception 'This sale is cancelled'; end if;
  if v_amount > v_sale.balance_due then
    raise exception 'Payment (%) is more than the balance due (%)', v_amount, v_sale.balance_due;
  end if;

  v_date := business_day(me.business_id, v_at);
  insert into payments(id, business_id, sale_id, kind, method, amount, business_date, received_by,
                       device_id, client_created_at, after_close)
  values (v_id, me.business_id, v_sale.id, 'payment', (p_payment->>'method')::payment_method, v_amount,
          v_date, me.id, p_payment->>'device_id', (p_payment->>'client_created_at')::timestamptz,
          is_day_closed(me.business_id, v_date));

  perform write_audit(me.business_id, me.id, 'payment.create', 'payment', v_id::text,
    jsonb_build_object('sale_id', v_sale.id, 'ref_no', v_sale.ref_no, 'method', p_payment->>'method', 'amount', v_amount));
  return jsonb_build_object('id', v_id, 'duplicate', false);
end $$;

-- ---------------------------------------------------------------------
-- Auditable adjustments (owner / cashier). Nothing is edited in place.
-- p_adj = {id, sale_id, type, reason, amount, method, to_employee_id}
--   cancel     : voids an unpaid sale (refund money first if any was paid)
--   refund     : money back to the customer (payment row) + reduces net sales
--   correction : +/- change to the sale value (e.g. wrong price keyed)
--   reassign   : sale credited to a different employee
-- ---------------------------------------------------------------------
create or replace function public.record_adjustment(p_adj jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me employees := require_employee(array['owner','cashier']::app_role[]);
  v_id uuid := (p_adj->>'id')::uuid;
  v_type adjustment_type := (p_adj->>'type')::adjustment_type;
  v_sale sale_ledger;
  v_amount numeric(12,2) := coalesce((p_adj->>'amount')::numeric, 0);
  v_reason text := trim(coalesce(p_adj->>'reason', ''));
  v_date date := business_day(me.business_id, now());
  v_delta numeric(12,2) := 0;
  v_payload jsonb := '{}'::jsonb;
  v_to employees;
begin
  if v_id is null then raise exception 'Adjustment id is required'; end if;
  if exists (select 1 from adjustments where id = v_id) then
    return jsonb_build_object('id', v_id, 'duplicate', true);
  end if;
  if length(v_reason) < 3 then raise exception 'Please give a reason'; end if;

  select * into v_sale from sale_ledger where id = (p_adj->>'sale_id')::uuid and business_id = me.business_id;
  if v_sale.id is null then raise exception 'Sale not found'; end if;
  if v_sale.cancelled then raise exception 'This sale is already cancelled'; end if;

  if v_type = 'cancel' then
    if v_sale.paid - v_sale.refunded > 0 then
      raise exception 'Refund the % already paid before cancelling', v_sale.paid - v_sale.refunded;
    end if;
    v_delta := -v_sale.net;

  elsif v_type = 'refund' then
    if v_amount <= 0 then raise exception 'Refund amount must be more than zero'; end if;
    if v_amount > v_sale.paid - v_sale.refunded then
      raise exception 'Refund (%) is more than was paid (%)', v_amount, v_sale.paid - v_sale.refunded;
    end if;
    if p_adj->>'method' is null then raise exception 'Choose how the money was returned'; end if;
    v_delta := -least(v_amount, v_sale.net);
    v_payload := jsonb_build_object('method', p_adj->>'method', 'payment_id', v_id);
    insert into payments(id, business_id, sale_id, kind, method, amount, business_date, received_by)
    values (v_id, me.business_id, v_sale.id, 'refund', (p_adj->>'method')::payment_method, v_amount, v_date, me.id);

  elsif v_type = 'correction' then
    if v_amount = 0 then raise exception 'Correction amount cannot be zero'; end if;
    if v_sale.net + v_amount < 0 then raise exception 'Correction would make the sale negative'; end if;
    v_delta := v_amount;

  elsif v_type = 'reassign' then
    select * into v_to from employees
    where id = (p_adj->>'to_employee_id')::uuid and business_id = me.business_id;
    if v_to.id is null then raise exception 'Employee not found'; end if;
    if v_to.id = v_sale.employee_id then raise exception 'Sale already belongs to %', v_to.name; end if;
    v_payload := jsonb_build_object('from_employee_id', v_sale.employee_id, 'to_employee_id', v_to.id);
  end if;

  insert into adjustments(id, business_id, sale_id, type, amount_delta, reason, payload, business_date, created_by)
  values (v_id, me.business_id, v_sale.id, v_type, v_delta,
          v_reason, v_payload, v_date, me.id);

  perform write_audit(me.business_id, me.id, 'adjustment.' || v_type, 'sale', v_sale.id::text,
    jsonb_build_object('ref_no', v_sale.ref_no, 'amount', v_amount, 'delta', v_delta,
                       'reason', v_reason, 'payload', v_payload));

  if v_type in ('cancel', 'refund', 'correction') then
    insert into notifications(business_id, kind, title, body, ref_id)
    values (me.business_id, v_type::text,
      initcap(v_type::text) || ' on sale #' || v_sale.ref_no,
      me.name || ': ' || v_reason ||
        case when v_type <> 'cancel' then ' (' || v_amount || ')' else '' end,
      v_sale.id::text);
  end if;
  return jsonb_build_object('id', v_id, 'duplicate', false);
end $$;

-- ---------------------------------------------------------------------
-- Daily totals + closing
-- Sales figures use the sale's trading day; collections use the day the
-- money moved. Refunds/corrections count on the day they were recorded.
-- ---------------------------------------------------------------------
create or replace function public.day_totals(p_date date, p_business uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_business uuid := coalesce(p_business, my_business_id());
  r jsonb;
begin
  if p_business is null then perform require_employee(array['owner','cashier']::app_role[]); end if;
  with s as (
    select s.id, s.discount, s.customer_count,
           exists(select 1 from adjustments a where a.sale_id = s.id and a.type = 'cancel') as cancelled,
           (select coalesce(sum(line_total), 0) from sale_items i where i.sale_id = s.id) as gross
    from sales s where s.business_id = v_business and s.business_date = p_date
  ), adj as (
    select coalesce(sum(amount_delta) filter (where type = 'correction'), 0) as corrections,
           coalesce(-sum(amount_delta) filter (where type = 'refund'), 0) as refund_value,
           count(*) filter (where type = 'cancel') as cancel_count,
           -- net value of sales voided today (stored on the cancel row)
           coalesce(-sum(amount_delta) filter (where type = 'cancel'), 0) as cancelled_value
    from adjustments a where a.business_id = v_business and a.business_date = p_date
  ), pay as (
    select
      coalesce(sum(amount) filter (where kind = 'payment' and method = 'cash'), 0) as cash_in,
      coalesce(sum(amount) filter (where kind = 'refund' and method = 'cash'), 0) as cash_out,
      coalesce(sum(case kind when 'payment' then amount else -amount end) filter (where method = 'card'), 0) as card,
      coalesce(sum(case kind when 'payment' then amount else -amount end) filter (where method in ('digital_wallet','bank_transfer')), 0) as digital,
      coalesce(sum(case kind when 'payment' then amount else -amount end) filter (where method = 'other'), 0) as other,
      coalesce(sum(amount) filter (where kind = 'refund'), 0) as refunds_paid,
      coalesce(sum(case kind when 'payment' then amount else -amount end), 0) as collected,
      count(*) filter (where after_close) as late_payments
    from payments where business_id = v_business and business_date = p_date
  )
  select jsonb_build_object(
    'business_date', p_date,
    'transactions', (select count(*) from s),
    'customers', (select coalesce(sum(customer_count), 0) from s where not cancelled),
    'gross_sales', (select coalesce(sum(gross), 0) from s),
    'discounts', (select coalesce(sum(discount), 0) from s),
    'corrections', adj.corrections,
    'cancelled_count', adj.cancel_count,
    'cancelled_value', adj.cancelled_value,
    'refunds', adj.refund_value,
    'net_sales', (select coalesce(sum(gross - discount), 0) from s) + adj.corrections - adj.refund_value - adj.cancelled_value,
    'cash_collected', pay.cash_in - pay.cash_out,
    'cash_in', pay.cash_in,
    'cash_refunded', pay.cash_out,
    'card_collected', pay.card,
    'digital_collected', pay.digital,
    'other_collected', pay.other,
    'total_collected', pay.collected,
    'refunds_paid', pay.refunds_paid,
    'outstanding', (select coalesce(sum(balance_due), 0) from sale_ledger l
                    where l.business_id = v_business and l.business_date = p_date),
    'late_entries', (select count(*) from sales where business_id = v_business and business_date = p_date and after_close) + pay.late_payments
  ) into r from adj, pay;
  return r;
end $$;

create or replace function public.close_day(p_date date, p_opening_float numeric, p_actual_cash numeric, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me employees := require_employee(array['owner','cashier']::app_role[]);
  v_totals jsonb;
  v_expected numeric(12,2);
  v_variance numeric(12,2);
  v_threshold numeric(12,2);
  v_id uuid;
begin
  if p_actual_cash is null or p_actual_cash < 0 then raise exception 'Enter the cash counted in the drawer'; end if;
  if p_date > business_day(me.business_id, now()) then raise exception 'You cannot close a future day'; end if;
  if is_day_closed(me.business_id, p_date) then raise exception 'This day is already closed'; end if;

  v_totals := day_totals(p_date, me.business_id);
  v_expected := coalesce(p_opening_float, 0) + (v_totals->>'cash_collected')::numeric;
  v_variance := p_actual_cash - v_expected;

  insert into day_closings(business_id, business_date, opening_float, expected_cash, actual_cash, variance, totals, notes, closed_by)
  values (me.business_id, p_date, coalesce(p_opening_float, 0), v_expected, p_actual_cash, v_variance, v_totals,
          nullif(trim(p_notes), ''), me.id)
  returning id into v_id;

  perform write_audit(me.business_id, me.id, 'day.close', 'day_closing', v_id::text,
    jsonb_build_object('date', p_date, 'expected', v_expected, 'actual', p_actual_cash, 'variance', v_variance));

  select variance_alert_threshold into v_threshold from businesses where id = me.business_id;
  insert into notifications(business_id, kind, title, body, ref_id)
  values (me.business_id, 'day_closed', 'Day closed: ' || to_char(p_date, 'DD Mon YYYY'),
          'Net sales ' || (v_totals->>'net_sales') || ', collected ' || (v_totals->>'total_collected') ||
          ', cash variance ' || v_variance || ' (by ' || me.name || ')', v_id::text);
  if abs(v_variance) > v_threshold then
    insert into notifications(business_id, kind, title, body, ref_id)
    values (me.business_id, 'variance', 'Cash discrepancy on ' || to_char(p_date, 'DD Mon'),
            'Expected ' || v_expected || ', counted ' || p_actual_cash || ' (' ||
            case when v_variance > 0 then '+' else '' end || v_variance || ')', v_id::text);
  end if;
  return jsonb_build_object('id', v_id, 'expected_cash', v_expected, 'variance', v_variance, 'totals', v_totals);
end $$;

create or replace function public.mark_notifications_read()
returns void language plpgsql security definer set search_path = public as $$
declare me employees := require_employee(array['owner']::app_role[]);
begin
  -- notifications are not part of the money ledger, so marking read is allowed
  update notifications set read_at = now() where business_id = me.business_id and read_at is null;
end $$;

-- Lets the staff-admin edge function (service role) attach a login to a new employee.
create or replace function public.link_staff_account(p_business uuid, p_user uuid, p_name text,
  p_username text, p_role public.app_role, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_role = 'owner' then raise exception 'Use a staff role'; end if;
  insert into employees(business_id, user_id, name, username, role)
  values (p_business, p_user, trim(p_name), lower(p_username), p_role) returning id into v_id;
  perform write_audit(p_business, p_actor, 'employee.create', 'employee', v_id::text,
    jsonb_build_object('name', p_name, 'username', p_username, 'role', p_role));
  return v_id;
end $$;
revoke execute on function public.link_staff_account(uuid, uuid, text, text, public.app_role, uuid) from public, anon, authenticated;

-- Public lookup used on the staff sign-in screen (shop code -> shop name only).
create or replace function public.shop_name_for_code(p_code text)
returns text language sql stable security definer set search_path = public as $$
  select name from businesses where shop_code = upper(trim(p_code))
$$;
grant execute on function public.shop_name_for_code(text) to anon, authenticated;

-- Internal helpers are not callable by clients.
revoke execute on function public.write_audit(uuid, uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.reject_mutation() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Realtime: devices subscribe to these tables (RLS still applies).
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.sales, public.sale_items, public.payments,
      public.adjustments, public.day_closings, public.services, public.employees, public.notifications;
  end if;
end $$;
