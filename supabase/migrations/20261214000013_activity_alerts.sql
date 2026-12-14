-- Salon24/7: activity log for the platform admin, with an email alert for each event.
-- Events: an app install (first open on a phone or browser), an owner starting to sign up,
-- and a new salon being created. Safe to run more than once.

-- 1. The log.
create table if not exists public.platform_events (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('install', 'signup', 'salon')),
  created_at  timestamptz not null default now(),
  user_id     uuid,
  business_id uuid,
  device_id   text,
  details     jsonb not null default '{}'::jsonb,
  emailed_at  timestamptz
);
create index if not exists platform_events_created_idx on public.platform_events (created_at desc);
create unique index if not exists platform_events_install_device on public.platform_events (device_id) where kind = 'install';
alter table public.platform_events enable row level security;  -- no policies: only definer functions read it

-- 2. Private settings: the shared secret the email function checks, so only this database can trigger it.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.alert_settings (
  id     int primary key default 1 check (id = 1),
  secret text not null default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  url    text not null default 'https://ysqcxhrxvcrfofzjxxpr.supabase.co/functions/v1/notify-admin'
);
insert into private.alert_settings (id) values (1) on conflict (id) do nothing;

do $$ begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net is not available here, so alert emails are off. The log still works.';
end $$;

-- 3. Each new event asks the notify-admin function to email it.
create or replace function public.platform_event_alert() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare s private.alert_settings;
begin
  if exists (select 1 from pg_extension where extname = 'pg_net') then
    select * into s from private.alert_settings where id = 1;
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 20000)'
      using s.url, jsonb_build_object('id', new.id),
            jsonb_build_object('Content-Type', 'application/json', 'x-alert-secret', s.secret);
  end if;
  return null;
exception when others then
  return null;  -- an email problem must never block a sign-up
end $$;
drop trigger if exists platform_event_alert on public.platform_events;
create trigger platform_event_alert after insert on public.platform_events
  for each row execute function public.platform_event_alert();
revoke all on function public.platform_event_alert() from public, anon, authenticated;

-- 4. Installs: the app calls this once on its first open. Anyone may call it; one row per device.
create or replace function public.log_app_install(p_device text, p_platform text default null, p_version text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_device is null or length(p_device) not between 8 and 64 then return; end if;
  insert into platform_events (kind, device_id, details)
  values ('install', p_device, jsonb_build_object('platform', left(coalesce(p_platform, ''), 20), 'version', left(coalesce(p_version, ''), 20)))
  on conflict do nothing;
end $$;
revoke all on function public.log_app_install(text, text, text) from public;
grant execute on function public.log_app_install(text, text, text) to anon, authenticated;

-- 5. Sign-ups: a new owner account (staff logins are made by the owner and are skipped).
create or replace function public.log_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is not null and new.email not like '%@staff.salon-app.local' then
    insert into platform_events (kind, user_id, details) values ('signup', new.id, jsonb_build_object('email', new.email));
  end if;
  return null;
exception when others then
  return null;
end $$;
drop trigger if exists log_signup on auth.users;
create trigger log_signup after insert on auth.users for each row execute function public.log_signup();
revoke all on function public.log_signup() from public, anon, authenticated;

-- 6. New salons.
create or replace function public.log_salon() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into platform_events (kind, business_id, user_id, details)
  values ('salon', new.id, auth.uid(), jsonb_build_object('salon', new.name, 'shop_code', new.shop_code, 'country', new.country));
  return null;
exception when others then
  return null;
end $$;
drop trigger if exists log_salon on public.businesses;
create trigger log_salon after insert on public.businesses for each row execute function public.log_salon();
revoke all on function public.log_salon() from public, anon, authenticated;

-- 7. Owner details for an event, read fresh (the salon's phone is often saved a moment after it is created).
create or replace function public.platform_event_info(e public.platform_events) returns jsonb
language sql stable security definer set search_path = public, auth as $$
  select e.details || jsonb_strip_nulls(jsonb_build_object(
    'email', coalesce(u.email, (select u2.email from employees o join auth.users u2 on u2.id = o.user_id
                                where o.business_id = e.business_id and o.role = 'owner' order by o.created_at limit 1)),
    'owner', (select o.name from employees o where o.role = 'owner'
              and (o.business_id = e.business_id or (e.business_id is null and o.user_id = e.user_id)) order by o.created_at limit 1),
    'salon', coalesce(b.name, (select b2.name from employees o join businesses b2 on b2.id = o.business_id
                               where e.business_id is null and o.user_id = e.user_id order by o.created_at limit 1)),
    'shop_code', b.shop_code,
    'country', b.country,
    'phone', coalesce(b.contact_phone, (select b2.contact_phone from employees o join businesses b2 on b2.id = o.business_id
                                        where e.business_id is null and o.user_id = e.user_id order by o.created_at limit 1))))
  from (select 1) one
  left join auth.users u on u.id = e.user_id
  left join businesses b on b.id = e.business_id
$$;
revoke all on function public.platform_event_info(public.platform_events) from public, anon, authenticated;
grant execute on function public.platform_event_info(public.platform_events) to service_role;

-- 8. Platform admin: the activity log.
create or replace function public.admin_list_events(p_kind text default null, p_limit int default 200)
returns table (id bigint, kind text, created_at timestamptz, info jsonb, emailed boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  return query select e.id, e.kind, e.created_at, public.platform_event_info(e), e.emailed_at is not null
    from platform_events e
    where p_kind is null or e.kind = p_kind
    order by e.created_at desc
    limit least(greatest(coalesce(p_limit, 200), 1), 1000);
end $$;
revoke all on function public.admin_list_events(text, int) from public, anon;
grant execute on function public.admin_list_events(text, int) to authenticated;

-- 9. Used by the notify-admin function (service role only).
create or replace function public.alert_event_for_email(p_id bigint, p_secret text)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare e platform_events; s private.alert_settings;
begin
  select * into s from private.alert_settings where id = 1;
  if s.secret is distinct from p_secret then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into e from platform_events where id = p_id;
  if not found then return null; end if;
  return jsonb_build_object('id', e.id, 'kind', e.kind, 'created_at', e.created_at, 'emailed', e.emailed_at is not null,
                            'info', public.platform_event_info(e));
end $$;
create or replace function public.alert_event_emailed(p_id bigint, p_secret text)
returns void language plpgsql security definer set search_path = public, private as $$
begin
  if (select secret from private.alert_settings where id = 1) is distinct from p_secret then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update platform_events set emailed_at = now() where id = p_id;
end $$;
revoke all on function public.alert_event_for_email(bigint, text) from public, anon, authenticated;
revoke all on function public.alert_event_emailed(bigint, text) from public, anon, authenticated;
grant execute on function public.alert_event_for_email(bigint, text) to service_role;
grant execute on function public.alert_event_emailed(bigint, text) to service_role;
