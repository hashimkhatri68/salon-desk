-- Subscriptions: the platform owner (MHK Digital Solutions) can switch shops and features on and off.
-- A shop past its paid-until date gets a grace period, then becomes read-only: data stays visible,
-- but no new sales, payments, corrections or closings are accepted (enforced by triggers below).

alter table public.businesses
  add column if not exists subscription_status text not null default 'active'
    check (subscription_status in ('active', 'suspended')),
  add column if not exists paid_until date,               -- null = no expiry
  add column if not exists grace_days int not null default 7 check (grace_days between 0 and 90),
  add column if not exists features jsonb not null default '{}'::jsonb,  -- e.g. {"reports": false}
  add column if not exists subscription_note text;

create table if not exists public.platform_admins (
  user_id    uuid primary key,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;  -- no policies: only definer functions read it

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.platform_admins where user_id = auth.uid())
$$;

-- 'active' | 'grace' | 'expired' | 'suspended'
create or replace function public.subscription_state(b public.businesses) returns text
language sql stable set search_path = public as $$
  select case
    when b.subscription_status = 'suspended' then 'suspended'
    when b.paid_until is null then 'active'
    when (now() at time zone b.timezone)::date <= b.paid_until then 'active'
    when (now() at time zone b.timezone)::date <= b.paid_until + b.grace_days then 'grace'
    else 'expired'
  end
$$;

create or replace function public.my_subscription() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'state', public.subscription_state(b),
    'paid_until', b.paid_until,
    'grace_days', b.grace_days,
    'grace_ends', case when b.paid_until is null then null else b.paid_until + b.grace_days end,
    'features', b.features,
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
    raise exception 'SUBSCRIPTION_INACTIVE: This shop''s SalonQA subscription is not active. Contact MHK Digital Solutions on 66443939.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists subscription_guard on public.sales;
create trigger subscription_guard before insert on public.sales for each row execute function public.enforce_subscription();
drop trigger if exists subscription_guard on public.payments;
create trigger subscription_guard before insert on public.payments for each row execute function public.enforce_subscription();
drop trigger if exists subscription_guard on public.adjustments;
create trigger subscription_guard before insert on public.adjustments for each row execute function public.enforce_subscription();
drop trigger if exists subscription_guard on public.day_closings;
create trigger subscription_guard before insert on public.day_closings for each row execute function public.enforce_subscription();

-- Platform admin: list every shop with its subscription.
create or replace function public.admin_list_shops() returns table (
  id uuid, name text, shop_code text, created_at timestamptz, subscription_status text, paid_until date,
  grace_days int, features jsonb, subscription_note text, state text, owner_email text, staff_count bigint, last_sale_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  return query
    select b.id, b.name, b.shop_code, b.created_at, b.subscription_status, b.paid_until, b.grace_days, b.features,
      b.subscription_note, public.subscription_state(b),
      (select u.email::text from public.employees e join auth.users u on u.id = e.user_id
        where e.business_id = b.id and e.role = 'owner' order by e.created_at limit 1),
      (select count(*) from public.employees e where e.business_id = b.id and e.active),
      (select max(s.created_at) from public.sales s where s.business_id = b.id)
    from public.businesses b order by b.created_at desc;
end $$;

create or replace function public.admin_set_subscription(p_business uuid, p_status text, p_paid_until date,
  p_grace_days int, p_features jsonb, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  update public.businesses set
    subscription_status = coalesce(p_status, subscription_status),
    paid_until = p_paid_until,
    grace_days = coalesce(p_grace_days, grace_days),
    features = coalesce(p_features, features),
    subscription_note = p_note
  where id = p_business;
  if not found then raise exception 'Shop not found'; end if;
  perform public.write_audit(p_business, null, 'subscription_changed', 'business', p_business::text,
    jsonb_build_object('status', p_status, 'paid_until', p_paid_until, 'grace_days', p_grace_days, 'features', p_features, 'by', auth.uid()));
end $$;

revoke all on function public.is_platform_admin() from public, anon;
revoke all on function public.subscription_state(public.businesses) from public, anon;
revoke all on function public.my_subscription() from public, anon;
revoke all on function public.enforce_subscription() from public, anon, authenticated;
revoke all on function public.admin_list_shops() from public, anon;
revoke all on function public.admin_set_subscription(uuid, text, date, int, jsonb, text) from public, anon;
grant execute on function public.is_platform_admin() to authenticated, service_role;
grant execute on function public.subscription_state(public.businesses) to authenticated, service_role;
grant execute on function public.my_subscription() to authenticated, service_role;
grant execute on function public.admin_list_shops() to authenticated;
grant execute on function public.admin_set_subscription(uuid, text, date, int, jsonb, text) to authenticated;
grant select on public.platform_admins to service_role;
