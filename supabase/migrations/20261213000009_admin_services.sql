-- Platform admin: load a salon's services and prices for them (price list setup service).
create or replace function public.admin_list_services(p_business uuid)
returns table (id uuid, name text, price numeric, active boolean, sort_order int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  return query select s.id, s.name, s.price, s.active, s.sort_order
    from public.services s where s.business_id = p_business order by s.sort_order, s.name;
end $$;

-- p_items: [{"id": uuid or null, "name": text, "price": number}]. An id updates that
-- service's price; no id adds a new service. Returns how many were saved.
create or replace function public.admin_save_services(p_business uuid, p_items jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  it jsonb; v_id uuid; v_name text; v_price numeric; v_old public.services; n int := 0;
begin
  if not public.is_platform_admin() then raise exception 'Only the platform admin can do this' using errcode = '42501'; end if;
  if not exists (select 1 from public.businesses where id = p_business) then raise exception 'Shop not found'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 300 then raise exception 'Send a list of up to 300 services'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    v_id := nullif(it->>'id', '')::uuid;
    v_name := left(trim(coalesce(it->>'name', '')), 80);
    v_price := (it->>'price')::numeric;
    if v_price is null or v_price < 0 then raise exception 'Price must be zero or more (%)', v_name; end if;
    v_old := null;
    if v_id is not null then
      select * into v_old from public.services where id = v_id and business_id = p_business;
      if v_old.id is null then raise exception 'Service not found in this shop'; end if;
      update public.services set price = v_price, updated_at = now() where id = v_id;
    else
      if v_name = '' then raise exception 'Each new service needs a name'; end if;
      select * into v_old from public.services where business_id = p_business and lower(name) = lower(v_name) limit 1;
      if v_old.id is not null then
        update public.services set price = v_price, updated_at = now() where id = v_old.id;
        v_id := v_old.id;
      else
        insert into public.services(business_id, name, price, active, sort_order)
        values (p_business, v_name, v_price, true,
          (select coalesce(max(sort_order), 0) + 1 from public.services where business_id = p_business))
        returning id into v_id;
      end if;
    end if;
    perform public.write_audit(p_business, null, case when v_old.id is null then 'service.create' else 'service.update' end,
      'service', v_id::text,
      jsonb_build_object('name', coalesce(v_old.name, v_name), 'price', v_price, 'old_price', v_old.price, 'by', 'SalonQA support'));
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.admin_list_services(uuid) from public, anon;
revoke all on function public.admin_save_services(uuid, jsonb) from public, anon;
grant execute on function public.admin_list_services(uuid) to authenticated;
grant execute on function public.admin_save_services(uuid, jsonb) to authenticated;
