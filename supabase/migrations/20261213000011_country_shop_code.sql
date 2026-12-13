-- Shop codes are given by Salon24/7 in one format: the salon's country code
-- followed by 4 digits, e.g. QA4821 (Qatar), AE1375 (UAE), SA9042 (Saudi Arabia).
-- Owners choose the country when they set up a salon. Existing salons keep
-- their current code until the platform admin gives them a new one, and staff
-- logins never break because they are tied to the fixed login_key.

-- 1. Country on each salon (ISO 3166 two-letter code).
alter table public.businesses add column if not exists country text;
alter table public.businesses drop constraint if exists businesses_country_check;
alter table public.businesses add constraint businesses_country_check check (country is null or country ~ '^[A-Z]{2}$');

-- Best guess for salons created before this change.
create or replace function public.country_from_setup(p_timezone text, p_currency text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_timezone = 'Asia/Qatar' or upper(p_currency) = 'QAR' then 'QA'
    when p_timezone = 'Asia/Dubai' or upper(p_currency) = 'AED' then 'AE'
    when p_timezone = 'Asia/Riyadh' or upper(p_currency) = 'SAR' then 'SA'
    when p_timezone = 'Asia/Kuwait' or upper(p_currency) = 'KWD' then 'KW'
    when p_timezone = 'Asia/Bahrain' or upper(p_currency) = 'BHD' then 'BH'
    when p_timezone = 'Asia/Muscat' or upper(p_currency) = 'OMR' then 'OM'
    else 'QA' end
$$;
update public.businesses set country = public.country_from_setup(timezone, currency) where country is null;

-- 2. A new unique code: country + 4 digits (5 digits once 4 run short).
create or replace function public.new_shop_code(p_country text) returns text
language plpgsql volatile set search_path = public as $$
declare
  v_cc text := upper(coalesce(nullif(trim(p_country), ''), 'QA'));
  v_code text;
  i int := 0;
begin
  if v_cc !~ '^[A-Z]{2}$' then raise exception 'Country must be a 2-letter code like QA'; end if;
  loop
    i := i + 1;
    v_code := v_cc || case when i <= 60 then (1000 + floor(random() * 9000))::int::text
                           else (10000 + floor(random() * 90000))::int::text end;
    exit when not exists (select 1 from businesses where shop_code = v_code or login_key = v_code);
  end loop;
  return v_code;
end $$;
revoke execute on function public.new_shop_code(text) from public, anon, authenticated;

-- 3. Creating a salon: the app sends the country; the code is given here.
create or replace function public.create_business(p_name text, p_owner_name text,
  p_currency text, p_timezone text, p_country text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_business uuid;
  v_owner uuid;
  v_cc text := upper(coalesce(nullif(trim(p_country), ''), public.country_from_setup(p_timezone, p_currency)));
  v_code text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from employees where user_id = auth.uid() and role <> 'owner') then
    raise exception 'Staff accounts cannot create a shop';
  end if;
  perform now() at time zone p_timezone; -- validates the timezone name
  v_code := public.new_shop_code(v_cc);

  insert into businesses(name, shop_code, currency, timezone, country)
  values (trim(p_name), v_code, upper(p_currency), p_timezone, v_cc) returning id into v_business;

  insert into employees(business_id, user_id, name, role)
  values (v_business, auth.uid(), trim(p_owner_name), 'owner') returning id into v_owner;

  insert into services(business_id, name, price, sort_order) values
    (v_business, 'Regular Haircut', 0, 1), (v_business, 'Beard Trim', 0, 2),
    (v_business, 'Haircut + Beard', 0, 3), (v_business, 'Hair Wash', 0, 4),
    (v_business, 'Hair Colour', 0, 5), (v_business, 'Facial', 0, 6),
    (v_business, 'Shaving', 0, 7), (v_business, 'Other Service', 0, 8);

  insert into owner_active_business(user_id, business_id) values (auth.uid(), v_business)
  on conflict (user_id) do update set business_id = excluded.business_id, updated_at = now();

  perform write_audit(v_business, v_owner, 'business.create', 'business', v_business::text,
    jsonb_build_object('name', p_name, 'currency', p_currency, 'timezone', p_timezone, 'country', v_cc, 'shop_code', v_code));
  return v_business;
end $$;
revoke execute on function public.create_business(text, text, text, text, text) from public, anon;
grant execute on function public.create_business(text, text, text, text, text) to authenticated, service_role;

-- Older app versions call the 4-argument version: guess the country from the time zone and currency.
create or replace function public.create_business(p_name text, p_owner_name text,
  p_currency text default 'USD', p_timezone text default 'UTC')
returns uuid language sql security definer set search_path = public as $$
  select public.create_business(p_name, p_owner_name, p_currency, p_timezone, public.country_from_setup(p_timezone, p_currency))
$$;

-- 4. Owners can no longer type their own code (p_shop_code is ignored, kept so older apps still save).
create or replace function public.update_business(p_name text, p_currency text, p_timezone text,
  p_variance_alert_threshold numeric, p_shop_code text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  me employees := require_employee(array['owner']::app_role[]);
begin
  perform now() at time zone p_timezone;
  update businesses set name = trim(p_name), currency = upper(p_currency), timezone = p_timezone,
         variance_alert_threshold = coalesce(p_variance_alert_threshold, 0)
  where id = me.business_id;
  perform write_audit(me.business_id, me.id, 'business.update', 'business', me.business_id::text,
    jsonb_build_object('name', p_name, 'currency', p_currency, 'timezone', p_timezone,
                       'variance_alert_threshold', p_variance_alert_threshold));
end $$;

-- 5. Platform admin: set the country and give the salon a new code in the standard format.
--    Staff keep their username and PIN; they just type the new code.
create or replace function public.admin_assign_shop_code(p_business uuid, p_country text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  b businesses;
  v_cc text;
  v_code text;
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  select * into b from businesses where id = p_business;
  if not found then raise exception 'Salon not found'; end if;
  v_cc := upper(coalesce(nullif(trim(p_country), ''), b.country, public.country_from_setup(b.timezone, b.currency)));
  v_code := public.new_shop_code(v_cc);
  update businesses set country = v_cc, shop_code = v_code where id = p_business;
  perform write_audit(p_business, null, 'business.shop_code', 'business', p_business::text,
    jsonb_build_object('old', b.shop_code, 'new', v_code, 'country', v_cc, 'by', 'Salon24/7 support'));
  return v_code;
end $$;
revoke execute on function public.admin_assign_shop_code(uuid, text) from public, anon;
grant execute on function public.admin_assign_shop_code(uuid, text) to authenticated, service_role;

revoke execute on function public.country_from_setup(text, text) from public, anon;
