-- Platform admin: fees, payment history, owner phone, salon details, unfinished sign-ups.

-- 1. Monthly fee and contact phone on each salon.
alter table public.businesses add column if not exists monthly_fee numeric(12,2) check (monthly_fee is null or monthly_fee >= 0);
alter table public.businesses add column if not exists contact_phone text check (contact_phone is null or length(contact_phone) <= 30);

-- 2. Subscription payments (renewals) recorded by the admin.
create table if not exists public.subscription_payments (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id),
  paid_on     date not null default current_date,
  amount      numeric(12,2) not null check (amount >= 0),
  method      text not null check (method in ('cash', 'card', 'transfer', 'other')),
  months      int check (months is null or months between 0 and 36),
  paid_until  date,            -- the salon's paid-until date after this payment
  note        text,
  created_by  uuid,
  created_at  timestamptz not null default now()
);
create index if not exists subscription_payments_business_idx on public.subscription_payments(business_id, paid_on desc);
alter table public.subscription_payments enable row level security;  -- no policies: admin functions only
revoke all on public.subscription_payments from anon, authenticated;
grant all on public.subscription_payments to service_role;

-- 3. Owner sets the salon's contact phone (asked at setup and in Settings).
create or replace function public.set_business_phone(p_business uuid, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare v text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9+ ]', '', 'g'), '');
begin
  if not exists (select 1 from employees where business_id = p_business and user_id = auth.uid() and role = 'owner' and active) then
    raise exception 'Only the salon owner can change this' using errcode = '42501';
  end if;
  update businesses set contact_phone = left(trim(v), 30) where id = p_business;
end $$;
revoke all on function public.set_business_phone(uuid, text) from public, anon;
grant execute on function public.set_business_phone(uuid, text) to authenticated;

-- 4. Shop list with more detail. The return type changes, so drop first.
drop function if exists public.admin_list_shops();
create function public.admin_list_shops() returns table (
  id uuid, name text, shop_code text, created_at timestamptz, subscription_status text, paid_until date,
  grace_days int, features jsonb, subscription_note text, state text, owner_email text, staff_count bigint, last_sale_at timestamptz,
  owner_name text, owner_user_id uuid, contact_phone text, monthly_fee numeric, currency text,
  services_count bigint, month_sales bigint, month_net numeric, last_payment_on date, paid_this_month numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  return query
    with own as (
      select distinct on (e.business_id) e.business_id, e.user_id, e.name
      from public.employees e where e.role = 'owner' order by e.business_id, e.created_at
    ), mon as (
      select l.business_id, count(*) filter (where not l.cancelled) as n, coalesce(sum(l.net), 0) as net
      from public.sale_ledger l where l.business_date >= date_trunc('month', current_date)::date group by l.business_id
    ), pay as (
      select p.business_id, max(p.paid_on) as last_on,
             coalesce(sum(p.amount) filter (where p.paid_on >= date_trunc('month', current_date)::date), 0) as this_month
      from public.subscription_payments p group by p.business_id
    )
    select b.id, b.name, b.shop_code, b.created_at, b.subscription_status, b.paid_until, b.grace_days, b.features,
      b.subscription_note, public.subscription_state(b),
      (select u.email::text from auth.users u where u.id = own.user_id),
      (select count(*) from public.employees e where e.business_id = b.id and e.active),
      (select max(s.created_at) from public.sales s where s.business_id = b.id),
      own.name, own.user_id, b.contact_phone, b.monthly_fee, b.currency,
      (select count(*) from public.services sv where sv.business_id = b.id and sv.active),
      coalesce(mon.n, 0), coalesce(mon.net, 0), pay.last_on, coalesce(pay.this_month, 0)
    from public.businesses b
    left join own on own.business_id = b.id
    left join mon on mon.business_id = b.id
    left join pay on pay.business_id = b.id
    order by b.created_at desc;
end $$;

-- 5. Fee and phone, set by the admin.
create or replace function public.admin_set_shop_info(p_business uuid, p_monthly_fee numeric, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  if p_monthly_fee is not null and p_monthly_fee < 0 then raise exception 'Fee must be zero or more'; end if;
  update public.businesses set monthly_fee = p_monthly_fee,
    contact_phone = nullif(left(trim(regexp_replace(coalesce(p_phone, ''), '[^0-9+ ]', '', 'g')), 30), '')
  where id = p_business;
  if not found then raise exception 'Shop not found'; end if;
end $$;

-- 6. Record a payment; optionally extend paid-until by whole months.
create or replace function public.admin_record_payment(p_business uuid, p_paid_on date, p_amount numeric,
  p_method text, p_months int, p_note text) returns date
language plpgsql security definer set search_path = public as $$
declare b public.businesses; v_until date; v_from date;
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  select * into b from public.businesses where id = p_business for update;
  if b.id is null then raise exception 'Shop not found'; end if;
  if p_amount is null or p_amount < 0 then raise exception 'Amount must be zero or more'; end if;
  v_until := b.paid_until;
  if coalesce(p_months, 0) > 0 then
    v_from := greatest(coalesce(b.paid_until, current_date), current_date);
    v_until := (v_from + make_interval(months => p_months))::date;
    update public.businesses set paid_until = v_until, subscription_status = 'active' where id = p_business;
  end if;
  insert into public.subscription_payments(business_id, paid_on, amount, method, months, paid_until, note, created_by)
  values (p_business, coalesce(p_paid_on, current_date), p_amount, coalesce(p_method, 'cash'), p_months, v_until, nullif(trim(p_note), ''), auth.uid());
  perform public.write_audit(p_business, null, 'subscription_changed', 'business', p_business::text,
    jsonb_build_object('payment', p_amount, 'method', p_method, 'months', p_months, 'paid_until', v_until, 'by', auth.uid()));
  return v_until;
end $$;

create or replace function public.admin_delete_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  delete from public.subscription_payments where id = p_payment;
end $$;

-- 7. Payments: one salon (p_business) or all salons between two dates (for income reports).
create or replace function public.admin_list_payments(p_business uuid default null, p_from date default null, p_to date default null)
returns table (id uuid, business_id uuid, business_name text, paid_on date, amount numeric, method text, months int, paid_until date, note text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  return query select p.id, p.business_id, b.name, p.paid_on, p.amount, p.method, p.months, p.paid_until, p.note
    from public.subscription_payments p join public.businesses b on b.id = p.business_id
    where (p_business is null or p.business_id = p_business)
      and (p_from is null or p.paid_on >= p_from) and (p_to is null or p.paid_on <= p_to)
    order by p.paid_on desc, p.created_at desc;
end $$;

-- 8. One salon's staff.
create or replace function public.admin_shop_staff(p_business uuid)
returns table (id uuid, name text, role text, username text, active boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  return query select e.id, e.name, e.role::text, e.username, e.active, e.created_at
    from public.employees e where e.business_id = p_business order by e.role, e.name;
end $$;

-- 9. Accounts that signed up but never set up a salon (staff logins and admins excluded).
create or replace function public.admin_unfinished_signups()
returns table (user_id uuid, email text, created_at timestamptz, confirmed boolean, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  return query select u.id, u.email::text, u.created_at, u.email_confirmed_at is not null, u.last_sign_in_at
    from auth.users u
    where not exists (select 1 from public.employees e where e.user_id = u.id)
      and not exists (select 1 from public.platform_admins pa where pa.user_id = u.id)
      and u.email not like '%@staff.salon-app.local'
    order by u.created_at desc;
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.admin_list_shops()', 'public.admin_set_shop_info(uuid, numeric, text)',
    'public.admin_record_payment(uuid, date, numeric, text, int, text)', 'public.admin_delete_payment(uuid)',
    'public.admin_list_payments(uuid, date, date)', 'public.admin_shop_staff(uuid)', 'public.admin_unfinished_signups()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
