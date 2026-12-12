-- Multi-salon: one owner login can own several salons and switch between them.
-- Staff logins stay tied to one salon. Each salon keeps its own subscription.
--
-- Every read policy and RPC already goes through current_employee() / my_business_id() /
-- my_role() / my_employee_id(). Those now pick the owner's *selected* salon, so the rest of
-- the schema works unchanged for whichever salon is active.

-- 1. An owner account may now have one owner row per salon.
alter table public.employees drop constraint if exists employees_user_id_key;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'employees_business_user_key') then
    alter table public.employees add constraint employees_business_user_key unique (business_id, user_id);
  end if;
end $$;
create index if not exists employees_user_idx on public.employees(user_id);

-- 2. Which salon each owner is looking at right now.
create table if not exists public.owner_active_business (
  user_id     uuid primary key,
  business_id uuid not null references public.businesses(id),
  updated_at  timestamptz not null default now()
);
alter table public.owner_active_business enable row level security;  -- no policies: definer functions only
revoke all on public.owner_active_business from anon, authenticated;

-- 3. Identity helpers follow the selected salon (staff have one row, so nothing changes for them).
-- The app sends the salon picked on that device in an "x-salon-id" header, so a phone and a
-- tablet can show different salons. Without the header (realtime, older app versions) the
-- owner's last choice is used, then their first salon.
create or replace function public.requested_salon() returns text
language sql stable set search_path = public as $$
  select nullif(coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json->>'x-salon-id', '')
$$;

create or replace function public.current_employee() returns public.employees
language sql stable security definer set search_path = public as $$
  select e.* from public.employees e
  left join public.owner_active_business a on a.user_id = e.user_id
  where e.user_id = auth.uid() and e.active
  order by (e.business_id::text = public.requested_salon()) desc nulls last,
           (e.business_id = a.business_id) desc nulls last, e.created_at
  limit 1
$$;

create or replace function public.my_business_id() returns uuid
language sql stable security definer set search_path = public as $$
  select (public.current_employee()).business_id
$$;

create or replace function public.my_role() returns public.app_role
language sql stable security definer set search_path = public as $$
  select (public.current_employee()).role
$$;

create or replace function public.my_employee_id() returns uuid
language sql stable security definer set search_path = public as $$
  select (public.current_employee()).id
$$;

-- 4. Owner's salons, with each one's subscription state.
create or replace function public.my_businesses() returns table (
  id uuid, name text, shop_code text, currency text, timezone text, state text, paid_until date, active boolean)
language sql stable security definer set search_path = public as $$
  select b.id, b.name, b.shop_code, b.currency, b.timezone, public.subscription_state(b), b.paid_until,
         b.id = public.my_business_id()
  from public.employees e join public.businesses b on b.id = e.business_id
  where e.user_id = auth.uid() and e.active and e.role = 'owner'
  order by b.created_at
$$;

create or replace function public.set_active_business(p_business uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from employees where user_id = auth.uid() and business_id = p_business
                 and active and role = 'owner') then
    raise exception 'You are not the owner of this salon' using errcode = '42501';
  end if;
  insert into owner_active_business(user_id, business_id) values (auth.uid(), p_business)
  on conflict (user_id) do update set business_id = excluded.business_id, updated_at = now();
end $$;

-- 5. Owners can add more salons; staff accounts cannot create one.
create or replace function public.create_business(p_name text, p_owner_name text,
  p_currency text default 'USD', p_timezone text default 'UTC')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_business uuid;
  v_owner uuid;
  v_code text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from employees where user_id = auth.uid() and role <> 'owner') then
    raise exception 'Staff accounts cannot create a shop';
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

  -- open the new salon straight away
  insert into owner_active_business(user_id, business_id) values (auth.uid(), v_business)
  on conflict (user_id) do update set business_id = excluded.business_id, updated_at = now();

  perform write_audit(v_business, v_owner, 'business.create', 'business', v_business::text,
    jsonb_build_object('name', p_name, 'currency', p_currency, 'timezone', p_timezone));
  return v_business;
end $$;

-- 6. "All salons" overview: totals per salon for a date range (owner's salons only).
create or replace function public.owner_overview(p_from date, p_to date) returns table (
  business_id uuid, name text, currency text, state text,
  transactions int, customers int, services int, net numeric, discount numeric, outstanding numeric,
  cancelled int, collected numeric, refunded numeric, cash numeric, card numeric, digital numeric)
language sql stable security definer set search_path = public as $$
  with mine as (
    select b.* from public.employees e join public.businesses b on b.id = e.business_id
    where e.user_id = auth.uid() and e.active and e.role = 'owner'
  ), s as (
    select l.business_id,
           count(*) filter (where not l.cancelled)::int as transactions,
           coalesce(sum(l.customer_count) filter (where not l.cancelled), 0)::int as customers,
           coalesce(sum(l.service_count) filter (where not l.cancelled), 0)::int as services,
           coalesce(sum(l.net), 0) as net,
           coalesce(sum(l.discount) filter (where not l.cancelled), 0) as discount,
           coalesce(sum(l.balance_due), 0) as outstanding,
           count(*) filter (where l.cancelled)::int as cancelled
    from public.sale_ledger l
    where l.business_id in (select id from mine) and l.business_date between p_from and p_to
    group by 1
  ), p as (
    select py.business_id,
           coalesce(sum(py.amount) filter (where py.kind = 'payment'), 0) as collected,
           coalesce(sum(py.amount) filter (where py.kind = 'refund'), 0) as refunded,
           coalesce(sum(case when py.kind = 'payment' then py.amount else -py.amount end) filter (where py.method = 'cash'), 0) as cash,
           coalesce(sum(case when py.kind = 'payment' then py.amount else -py.amount end) filter (where py.method = 'card'), 0) as card,
           coalesce(sum(case when py.kind = 'payment' then py.amount else -py.amount end) filter (where py.method not in ('cash', 'card')), 0) as digital
    from public.payments py
    where py.business_id in (select id from mine) and py.business_date between p_from and p_to
    group by 1
  )
  select m.id, m.name, m.currency, public.subscription_state(m),
         coalesce(s.transactions, 0), coalesce(s.customers, 0), coalesce(s.services, 0),
         coalesce(s.net, 0), coalesce(s.discount, 0), coalesce(s.outstanding, 0), coalesce(s.cancelled, 0),
         coalesce(p.collected, 0), coalesce(p.refunded, 0), coalesce(p.cash, 0), coalesce(p.card, 0), coalesce(p.digital, 0)
  from mine m left join s on s.business_id = m.id left join p on p.business_id = m.id
  order by m.created_at
$$;

revoke all on function public.my_businesses() from public, anon;
revoke all on function public.set_active_business(uuid) from public, anon;
revoke all on function public.owner_overview(date, date) from public, anon;
grant execute on function public.my_businesses() to authenticated;
grant execute on function public.set_active_business(uuid) to authenticated;
grant execute on function public.owner_overview(date, date) to authenticated;
grant execute on function public.create_business(text, text, text, text) to authenticated;
