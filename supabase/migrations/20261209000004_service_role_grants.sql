-- The staff-admin Edge Function runs as service_role. Newer Supabase projects
-- don't grant it table/function access by default, so grant what it needs.
grant usage on schema public to service_role;
grant select on all tables in schema public to service_role;
grant insert on public.audit_log to service_role;
grant execute on all functions in schema public to service_role;
