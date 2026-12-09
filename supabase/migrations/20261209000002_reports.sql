-- Report helpers. SECURITY INVOKER on purpose: they read through
-- sale_ledger / payments with the caller's RLS, so a barber only ever
-- aggregates their own sales and gets no collections outside them.
-- Results are grouped (days x employees), so they stay small for long ranges.

create or replace function public.sales_by_day(p_from date, p_to date)
returns table (
  business_date date, employee_id uuid, transactions int, customers int, services int,
  gross numeric, discount numeric, net numeric, cancelled int, outstanding numeric
) language sql stable security invoker set search_path = public as $$
  select l.business_date, l.employee_id,
         count(*)::int,
         coalesce(sum(l.customer_count) filter (where not l.cancelled), 0)::int,
         coalesce(sum(l.service_count) filter (where not l.cancelled), 0)::int,
         sum(l.gross), sum(l.discount), sum(l.net),
         count(*) filter (where l.cancelled)::int,
         sum(l.balance_due)
  from public.sale_ledger l
  where l.business_date between p_from and p_to
  group by 1, 2
  order by 1, 2
$$;

create or replace function public.collections_by_day(p_from date, p_to date)
returns table (business_date date, method public.payment_method, collected numeric, refunded numeric)
language sql stable security invoker set search_path = public as $$
  select p.business_date, p.method,
         coalesce(sum(p.amount) filter (where p.kind = 'payment'), 0),
         coalesce(sum(p.amount) filter (where p.kind = 'refund'), 0)
  from public.payments p
  where p.business_date between p_from and p_to
  group by 1, 2
  order by 1, 2
$$;

-- Services performed per employee in a range (for performance screens).
create or replace function public.services_by_employee(p_from date, p_to date)
returns table (employee_id uuid, service_name text, quantity int, revenue numeric)
language sql stable security invoker set search_path = public as $$
  select l.employee_id, i.service_name, sum(i.quantity)::int, sum(i.line_total)
  from public.sale_ledger l
  join public.sale_items i on i.sale_id = l.id
  where l.business_date between p_from and p_to and not l.cancelled
  group by 1, 2
  order by 1, 4 desc
$$;

grant execute on function public.sales_by_day(date, date) to authenticated;
grant execute on function public.collections_by_day(date, date) to authenticated;
grant execute on function public.services_by_employee(date, date) to authenticated;
