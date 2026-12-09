-- Only signed-in users may call the app's RPCs; shop_name_for_code stays public
-- so the staff login screen can show the shop name before sign-in.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and p.proname <> 'link_staff_account'
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.proname = 'shop_name_for_code' then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
alter function public.effective_time set search_path = public;
alter function public.reject_mutation set search_path = public;
