-- Let the owner pick a simple shop code. Staff logins are tied to an
-- immutable login_key (the shop's first code), so changing the code never
-- breaks existing staff accounts.
alter table public.businesses add column if not exists login_key text;
update public.businesses set login_key = shop_code where login_key is null;

create or replace function public.set_login_key() returns trigger
language plpgsql set search_path = public as $$
begin
  new.login_key := coalesce(new.login_key, new.shop_code);
  return new;
end $$;
drop trigger if exists businesses_login_key on public.businesses;
create trigger businesses_login_key before insert on public.businesses
  for each row execute function public.set_login_key();
alter table public.businesses alter column login_key set not null;
create unique index if not exists businesses_login_key_key on public.businesses(login_key);

alter table public.businesses drop constraint if exists businesses_shop_code_check;
alter table public.businesses add constraint businesses_shop_code_check check (shop_code ~ '^[A-Z0-9]{3,12}$');

-- Public lookup used by the staff sign-in screen.
create or replace function public.shop_for_code(p_code text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('name', name, 'login_key', login_key)
  from businesses where shop_code = upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'))
$$;
revoke execute on function public.shop_for_code(text) from public;
grant execute on function public.shop_for_code(text) to anon, authenticated, service_role;

drop function if exists public.update_business(text, text, text, numeric);
create or replace function public.update_business(p_name text, p_currency text, p_timezone text,
  p_variance_alert_threshold numeric, p_shop_code text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  me employees := require_employee(array['owner']::app_role[]);
  v_code text := nullif(upper(regexp_replace(coalesce(p_shop_code, ''), '\s', '', 'g')), '');
begin
  perform now() at time zone p_timezone;
  if v_code is not null then
    if v_code !~ '^[A-Z0-9]{3,12}$' then
      raise exception 'Shop code: 3 to 12 letters or numbers, no spaces';
    end if;
    if exists (select 1 from businesses where shop_code = v_code and id <> me.business_id) then
      raise exception 'That shop code is already taken. Try another one.';
    end if;
  end if;
  update businesses set name = trim(p_name), currency = upper(p_currency), timezone = p_timezone,
         variance_alert_threshold = coalesce(p_variance_alert_threshold, 0),
         shop_code = coalesce(v_code, shop_code)
  where id = me.business_id;
  perform write_audit(me.business_id, me.id, 'business.update', 'business', me.business_id::text,
    jsonb_build_object('name', p_name, 'currency', p_currency, 'timezone', p_timezone,
                       'variance_alert_threshold', p_variance_alert_threshold, 'shop_code', v_code));
end $$;
revoke execute on function public.update_business(text, text, text, numeric, text) from public, anon;
grant execute on function public.update_business(text, text, text, numeric, text) to authenticated, service_role;

-- Internal helpers stay off-limits to clients.
revoke execute on function public.write_audit(uuid, uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.set_login_key() from public, anon, authenticated;
