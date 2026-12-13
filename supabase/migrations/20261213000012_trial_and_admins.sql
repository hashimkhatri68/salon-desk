-- Salon24/7: 7-day free trial for new salons, and admins managed from the admin panel.
-- Safe to run more than once. Existing salons are not changed.

-- 1. Trial flag. New salons start a 7-day trial; when it ends the salon is read-only
--    until the admin records a payment or sets a paid-until date.
alter table public.businesses add column if not exists trial boolean not null default false;

create or replace function public.start_trial() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.paid_until is null then
    new.trial := true;
    new.paid_until := (now() at time zone coalesce(new.timezone, 'Asia/Qatar'))::date + 7;
    new.grace_days := 0;
  end if;
  return new;
end $$;
drop trigger if exists start_trial on public.businesses;
create trigger start_trial before insert on public.businesses for each row execute function public.start_trial();
revoke all on function public.start_trial() from public, anon, authenticated;

create or replace function public.my_subscription() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'state', public.subscription_state(b),
    'paid_until', b.paid_until,
    'grace_days', b.grace_days,
    'grace_ends', case when b.paid_until is null then null else b.paid_until + b.grace_days end,
    'features', b.features,
    'trial', b.trial,
    'is_admin', public.is_platform_admin())
  from public.businesses b where b.id = public.my_business_id()
$$;

create or replace function public.enforce_subscription() returns trigger
language plpgsql security definer set search_path = public as $$
declare b public.businesses; st text;
begin
  select * into b from public.businesses where id = new.business_id;
  st := public.subscription_state(b);
  if st in ('expired', 'suspended') then
    if b.trial and st = 'expired' then
      raise exception 'SUBSCRIPTION_INACTIVE: Your free trial has ended. Call or WhatsApp +974-66443939 to subscribe.' using errcode = 'P0001';
    end if;
    raise exception 'SUBSCRIPTION_INACTIVE: This shop''s Salon24/7 subscription is not active. Call or WhatsApp +974-66443939.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Admin changes the paid-until date: the trial is over.
create or replace function public.admin_set_subscription(p_business uuid, p_status text, p_paid_until date,
  p_grace_days int, p_features jsonb, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  update public.businesses set
    trial = trial and p_paid_until is not distinct from paid_until and coalesce(p_status, subscription_status) = subscription_status,
    subscription_status = coalesce(p_status, subscription_status),
    paid_until = p_paid_until,
    grace_days = case when trial and p_paid_until is distinct from paid_until and coalesce(p_grace_days, 0) = 0 then 7 else coalesce(p_grace_days, grace_days) end,
    features = coalesce(p_features, features),
    subscription_note = p_note
  where id = p_business;
  if not found then raise exception 'Shop not found'; end if;
  perform public.write_audit(p_business, null, 'subscription_changed', 'business', p_business::text,
    jsonb_build_object('status', p_status, 'paid_until', p_paid_until, 'grace_days', p_grace_days, 'features', p_features, 'by', auth.uid()));
end $$;

-- Recording a payment for months ends the trial; paid months start today, not at the trial's end.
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
    v_from := case when b.trial then current_date else greatest(coalesce(b.paid_until, current_date), current_date) end;
    v_until := (v_from + make_interval(months => p_months))::date;
    update public.businesses set paid_until = v_until, subscription_status = 'active', trial = false,
      grace_days = case when b.trial then 7 else grace_days end
    where id = p_business;
  end if;
  insert into public.subscription_payments(business_id, paid_on, amount, method, months, paid_until, note, created_by)
  values (p_business, coalesce(p_paid_on, current_date), p_amount, coalesce(p_method, 'cash'), p_months, v_until, nullif(trim(p_note), ''), auth.uid());
  perform public.write_audit(p_business, null, 'subscription_changed', 'business', p_business::text,
    jsonb_build_object('payment', p_amount, 'method', p_method, 'months', p_months, 'paid_until', v_until, 'by', auth.uid()));
  return v_until;
end $$;

-- Admin list gains the trial flag.
drop function if exists public.admin_list_shops();
create function public.admin_list_shops() returns table (
  id uuid, name text, shop_code text, created_at timestamptz, subscription_status text, paid_until date,
  grace_days int, features jsonb, subscription_note text, state text, owner_email text, staff_count bigint, last_sale_at timestamptz,
  owner_name text, owner_user_id uuid, contact_phone text, monthly_fee numeric, currency text,
  services_count bigint, month_sales bigint, month_net numeric, last_payment_on date, paid_this_month numeric, trial boolean)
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
      coalesce(mon.n, 0), coalesce(mon.net, 0), pay.last_on, coalesce(pay.this_month, 0), b.trial
    from public.businesses b
    left join own on own.business_id = b.id
    left join mon on mon.business_id = b.id
    left join pay on pay.business_id = b.id
    order by b.created_at desc;
end $$;

-- 2. Admins, managed from the admin panel.
create or replace function public.admin_list_admins() returns table (user_id uuid, email text, added_at timestamptz, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  return query
    select pa.user_id, u.email::text, pa.created_at, pa.user_id = auth.uid()
    from public.platform_admins pa left join auth.users u on u.id = pa.user_id
    order by pa.created_at;
end $$;

create or replace function public.admin_add_admin(p_email text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if v_user is null then
    raise exception 'NO_ACCOUNT: There is no Salon24/7 account with this email yet. Ask them to open Salon24/7, tap "I''m the owner" and sign in with this email once. Then add them again.';
  end if;
  insert into public.platform_admins(user_id) values (v_user) on conflict do nothing;
  return v_user;
end $$;

create or replace function public.admin_remove_admin(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'You can''t remove your own admin access.'; end if;
  if (select count(*) from public.platform_admins) <= 1 then raise exception 'There must always be at least one admin.'; end if;
  delete from public.platform_admins where user_id = p_user;
end $$;

do $$ declare f text; begin
  foreach f in array array['public.admin_list_shops()', 'public.admin_list_admins()', 'public.admin_add_admin(text)',
    'public.admin_remove_admin(uuid)', 'public.admin_record_payment(uuid, date, numeric, text, int, text)',
    'public.admin_set_subscription(uuid, text, date, int, jsonb, text)', 'public.my_subscription()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function public.enforce_subscription() from public, anon, authenticated;
