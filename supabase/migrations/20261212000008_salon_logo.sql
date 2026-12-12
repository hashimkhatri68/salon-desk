-- Salon logos: each salon can show its own logo (header, PDF reports).
-- Files live in the public "salon-logos" storage bucket under <business_id>/...;
-- only that salon's owner can upload or delete them.

alter table public.businesses add column if not exists logo_url text;

create or replace function public.owns_salon_folder(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.employees e
    where e.user_id = auth.uid() and e.active and e.role = 'owner'
      and e.business_id::text = split_part(p_name, '/', 1))
$$;
revoke all on function public.owns_salon_folder(text) from public, anon;
grant execute on function public.owns_salon_folder(text) to authenticated;

-- Storage exists on Supabase (not on a plain local Postgres used for tests).
do $outer$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute $q$
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('salon-logos', 'salon-logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
    $q$;
    execute $q$ drop policy if exists salon_logos_insert on storage.objects $q$;
    execute $q$ drop policy if exists salon_logos_update on storage.objects $q$;
    execute $q$ drop policy if exists salon_logos_delete on storage.objects $q$;
    execute $q$ create policy salon_logos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'salon-logos' and public.owns_salon_folder(name)) $q$;
    execute $q$ create policy salon_logos_update on storage.objects for update to authenticated
  using (bucket_id = 'salon-logos' and public.owns_salon_folder(name)) $q$;
    execute $q$ create policy salon_logos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'salon-logos' and public.owns_salon_folder(name)) $q$;
    execute $q$ drop policy if exists salon_logos_select on storage.objects $q$;
    execute $q$ create policy salon_logos_select on storage.objects for select to authenticated
  using (bucket_id = 'salon-logos' and public.owns_salon_folder(name)) $q$;
  end if;
end $outer$;

-- Owner sets (or clears, with null) the logo of one of their salons.
create or replace function public.set_business_logo(p_business uuid, p_url text) returns void
language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
begin
  select id into v_owner from employees
  where user_id = auth.uid() and business_id = p_business and active and role = 'owner';
  if v_owner is null then raise exception 'Only the salon owner can change the logo' using errcode = '42501'; end if;
  if p_url is not null and p_url !~ '^https://[^ ]+/storage/v1/object/public/salon-logos/' then
    raise exception 'Logo must be uploaded through the app';
  end if;
  update businesses set logo_url = p_url where id = p_business;
  perform write_audit(p_business, v_owner, 'business.logo', 'business', p_business::text,
    jsonb_build_object('logo_url', p_url));
end $$;
revoke all on function public.set_business_logo(uuid, text) from public, anon;
grant execute on function public.set_business_logo(uuid, text) to authenticated;
