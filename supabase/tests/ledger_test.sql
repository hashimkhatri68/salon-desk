-- Ledger / RLS / idempotency tests. Any failed assert aborts with an error.
\set ON_ERROR_STOP on
set client_min_messages = warning;

create or replace function pg_temp.as_user(u text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', u, false)
$$;
create or replace function pg_temp.assert(ok boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'ASSERT FAILED: %', msg; end if; end $$;
create or replace function pg_temp.expect_error(stmt text, fragment text) returns void language plpgsql as $$
begin
  execute stmt;
  raise exception 'ASSERT FAILED: expected error containing "%" from: %', fragment, stmt;
exception when others then
  if sqlerrm like 'ASSERT FAILED%' then raise; end if;
  if position(lower(fragment) in lower(sqlerrm)) = 0 then
    raise exception 'ASSERT FAILED: expected "%" got "%"', fragment, sqlerrm;
  end if;
end $$;
grant execute on all functions in schema pg_temp to authenticated;

-- Owner creates a shop -------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
select public.create_business('Test Cuts', 'Olivia Owner', 'gbp', 'Europe/London') as biz \gset
select pg_temp.assert((select count(*) from services) = 8, 'default services seeded');
select pg_temp.assert((select currency from businesses) = 'GBP', 'currency upper-cased');
select public.upsert_service(id, name, 20, true, null) from services where name = 'Regular Haircut';
select public.upsert_service(id, name, 10, true, null) from services where name = 'Beard Trim';
-- (owners may add more salons: see MULTI-SALON TESTS at the end)
reset role;

-- Staff accounts (what the edge function does) -------------------------
select public.link_staff_account(:'biz', '00000000-0000-0000-0000-00000000000b', 'Ben Barber', 'ben', 'barber', null) as ben \gset
select public.link_staff_account(:'biz', '00000000-0000-0000-0000-00000000000d', 'Dan Barber', 'dan', 'barber', null) as dan \gset
select public.link_staff_account(:'biz', '00000000-0000-0000-0000-00000000000c', 'Cara Cashier', 'cara', 'cashier', null) as cara \gset
select id as haircut from services where name = 'Regular Haircut' \gset
select id as beard from services where name = 'Beard Trim' \gset

-- Barber records a 2-service bill, paid cash ---------------------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
set role authenticated;
select public.record_sale(jsonb_build_object(
  'id', '11111111-1111-1111-1111-111111111111', 'discount', 5,
  'items', jsonb_build_array(
     jsonb_build_object('service_id', :'haircut', 'unit_price', 1),   -- barber cannot override list price
     jsonb_build_object('service_id', :'beard')),
  'payments', jsonb_build_array(jsonb_build_object('id','21111111-1111-1111-1111-111111111111','method','cash','amount',25))
)) as r1 \gset
-- Same sale sent again (retry / second device / offline resync) --------
select public.record_sale(jsonb_build_object('id', '11111111-1111-1111-1111-111111111111',
  'items', jsonb_build_array(jsonb_build_object('service_id', :'haircut')))) as r2 \gset
select pg_temp.assert((:'r2'::jsonb->>'duplicate')::boolean, 'duplicate detected');
select pg_temp.assert((select count(*) from sales) = 1, 'no duplicate sale row');
select pg_temp.assert((select gross from sale_ledger) = 30, 'gross uses list price');
select pg_temp.assert((select net from sale_ledger) = 25, 'net = gross - discount');
select pg_temp.assert((select status from sale_ledger) = 'paid', 'status paid');
-- barbers cannot record for someone else, overpay, or adjust
select pg_temp.expect_error(format($$select public.record_sale('{"id":"%s","employee_id":"%s","items":[{"service_id":"%s"}]}')$$,
  gen_random_uuid(), :'dan', :'haircut'), 'own services');
select pg_temp.expect_error(format($$select public.record_adjustment('{"id":"%s","sale_id":"11111111-1111-1111-1111-111111111111","type":"cancel","reason":"test"}')$$,
  gen_random_uuid()), 'not allowed');
-- append-only: direct writes are refused
select pg_temp.expect_error($$update sales set discount = 0$$, 'permission denied');
select pg_temp.expect_error($$delete from payments$$, 'permission denied');
reset role;
select pg_temp.expect_error($$update sales set discount = 0$$, 'append-only');
select pg_temp.expect_error($$delete from sale_items$$, 'append-only');

-- Dan records an unpaid sale; Ben must not see it ------------------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
set role authenticated;
select public.record_sale(jsonb_build_object('id', '33333333-3333-3333-3333-333333333333',
  'items', jsonb_build_array(jsonb_build_object('service_id', :'haircut')))) ;
select pg_temp.assert((select count(*) from sale_ledger) = 1, 'dan sees only his sale');
select pg_temp.assert((select status from sale_ledger) = 'unpaid', 'unpaid');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.assert((select count(*) from sale_ledger) = 1, 'ben sees only his sale');
select pg_temp.assert((select count(*) from day_closings) = 0 and (select count(*) from audit_log) = 0, 'barber cannot read closings/audit');
select pg_temp.expect_error($$select public.day_totals(current_date)$$, 'not allowed');

-- Cashier: partial payment, overpay guard, card, refund, correction --------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.assert((select count(*) from sale_ledger) = 2, 'cashier sees all sales');
select public.record_payment('{"id":"43333333-3333-3333-3333-333333333333","sale_id":"33333333-3333-3333-3333-333333333333","method":"card","amount":15}');
select public.record_payment('{"id":"43333333-3333-3333-3333-333333333333","sale_id":"33333333-3333-3333-3333-333333333333","method":"card","amount":15}');
select pg_temp.assert((select paid from sale_ledger where id = '33333333-3333-3333-3333-333333333333') = 15, 'payment idempotent');
select pg_temp.assert((select status from sale_ledger where id = '33333333-3333-3333-3333-333333333333') = 'partial', 'partial');
select pg_temp.expect_error($$select public.record_payment('{"id":"53333333-3333-3333-3333-333333333333","sale_id":"33333333-3333-3333-3333-333333333333","method":"cash","amount":6}')$$, 'more than the balance');
select pg_temp.expect_error($$select public.record_adjustment('{"id":"63333333-3333-3333-3333-333333333333","sale_id":"33333333-3333-3333-3333-333333333333","type":"cancel","reason":"walked out"}')$$, 'Refund');
-- refund 10 cash on Ben's paid sale
select public.record_adjustment('{"id":"71111111-1111-1111-1111-111111111111","sale_id":"11111111-1111-1111-1111-111111111111","type":"refund","amount":10,"method":"cash","reason":"unhappy with beard"}');
select pg_temp.assert((select net from sale_ledger where id = '11111111-1111-1111-1111-111111111111') = 15, 'net after refund');
select pg_temp.assert((select status from sale_ledger where id = '11111111-1111-1111-1111-111111111111') = 'refunded', 'refunded status');
-- correction: Dan's haircut was actually 18, then customer pays rest
select public.record_adjustment('{"id":"81111111-1111-1111-1111-111111111111","sale_id":"33333333-3333-3333-3333-333333333333","type":"correction","amount":-2,"reason":"student price"}');
select pg_temp.assert((select balance_due from sale_ledger where id = '33333333-3333-3333-3333-333333333333') = 3, 'balance after correction');
select public.record_payment('{"id":"93333333-3333-3333-3333-333333333333","sale_id":"33333333-3333-3333-3333-333333333333","method":"digital_wallet","amount":3}');
select pg_temp.assert((select status from sale_ledger where id = '33333333-3333-3333-3333-333333333333') = 'paid', 'paid after correction');
-- a third sale is cancelled before payment
select public.record_sale(jsonb_build_object('id', 'aaaaaaaa-3333-3333-3333-333333333333', 'employee_id', :'ben',
  'items', jsonb_build_array(jsonb_build_object('service_id', :'beard', 'unit_price', 12))));
select pg_temp.assert((select gross from sale_ledger where id = 'aaaaaaaa-3333-3333-3333-333333333333') = 12, 'cashier price override');
select public.record_adjustment('{"id":"bbbbbbbb-3333-3333-3333-333333333333","sale_id":"aaaaaaaa-3333-3333-3333-333333333333","type":"cancel","reason":"keyed twice"}');
select pg_temp.assert((select status from sale_ledger where id = 'aaaaaaaa-3333-3333-3333-333333333333') = 'cancelled', 'cancelled');
select pg_temp.expect_error($$select public.record_payment('{"id":"cccccccc-3333-3333-3333-333333333333","sale_id":"aaaaaaaa-3333-3333-3333-333333333333","method":"cash","amount":1}')$$, 'cancelled');
-- reassign Dan's sale to Ben: Ben now sees it
select public.record_adjustment(jsonb_build_object('id','dddddddd-3333-3333-3333-333333333333','sale_id','33333333-3333-3333-3333-333333333333','type','reassign','to_employee_id',:'ben','reason','wrong barber picked'));
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.assert((select count(*) from sale_ledger where employee_id = :'ben') = 3, 'reassigned sale visible to and credited to ben');

-- Day totals + closing -------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.day_totals(business_day(:'biz', now())) as t \gset
\echo :t
-- gross 30+20+12=62, discounts 5, corrections -2, refunds 10, cancelled 12 -> net 33
select pg_temp.assert((:'t'::jsonb->>'gross_sales')::numeric = 62, 'gross');
select pg_temp.assert((:'t'::jsonb->>'net_sales')::numeric = 33, 'net 33');
select pg_temp.assert((select sum(net) from sale_ledger) = 33, 'ledger net agrees with day totals');
select pg_temp.assert((:'t'::jsonb->>'cash_collected')::numeric = 15, 'cash 25-10');
select pg_temp.assert((:'t'::jsonb->>'card_collected')::numeric = 15, 'card');
select pg_temp.assert((:'t'::jsonb->>'digital_collected')::numeric = 3, 'digital');
select pg_temp.assert((:'t'::jsonb->>'total_collected')::numeric = 33, 'collected = net when nothing outstanding');
select pg_temp.assert((:'t'::jsonb->>'outstanding')::numeric = 0, 'outstanding');
select pg_temp.assert((:'t'::jsonb->>'customers')::numeric = 2, 'customers excl cancelled');
select public.close_day(business_day(:'biz', now()), 50, 60, 'short a fiver') as c \gset
select pg_temp.assert((:'c'::jsonb->>'expected_cash')::numeric = 65, 'expected = float + cash');
select pg_temp.assert((:'c'::jsonb->>'variance')::numeric = -5, 'variance');
select pg_temp.expect_error(format($$select public.close_day(%L, 0, 0)$$, business_day(:'biz', now())), 'already closed');
-- late entry after closing is kept and flagged, not lost
select public.record_sale(jsonb_build_object('id', 'eeeeeeee-3333-3333-3333-333333333333', 'employee_id', :'ben',
  'items', jsonb_build_array(jsonb_build_object('service_id', :'haircut'))));
select pg_temp.assert((select after_close from sales where id = 'eeeeeeee-3333-3333-3333-333333333333'), 'late entry flagged');
select pg_temp.assert((select count(*) from notifications) = 0, 'cashier cannot read owner alerts');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.assert((select count(*) from notifications where kind = 'variance') = 1, 'variance alert');
select pg_temp.assert((select count(*) from notifications) = 5, 'refund+correction+cancel+closed+variance alerts');
select pg_temp.assert((select count(*) from audit_log) >= 12, 'audit trail written');
select pg_temp.assert((select count(*) from sale_ledger) = 4, 'owner sees all');
reset role;
\echo ALL LEDGER TESTS PASSED

-- Report helpers respect RLS ------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
select pg_temp.assert((select sum(net) from sales_by_day(current_date - 1, current_date + 1)) = 53, 'owner report net (33 + late 20)');
select pg_temp.assert((select sum(collected - refunded) from collections_by_day(current_date - 1, current_date + 1)) = 33, 'owner collections');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.assert((select count(*) from sales_by_day(current_date - 1, current_date + 1) where employee_id = :'dan') = 0, 'dan has no credited sales after reassign');
select pg_temp.assert((select count(*) from sale_ledger where employee_id <> :'dan') = 1, 'dan still sees the sale he keyed (credited to ben)');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.assert((select count(*) from sale_ledger) = 4, 'ben sees his 3 + late entry');
reset role;
\echo REPORT TESTS PASSED

-- Shop codes are given by the app (country + digits); owners can't change them;
-- the admin can give a new one and login_key stays put so staff logins keep working.
do $$
declare b businesses; j json; v_code text; v_new uuid;
begin
  select * into b from businesses order by created_at limit 1;
  perform set_config('request.jwt.claim.sub', (select user_id::text from employees where business_id = b.id and role = 'owner' limit 1), true);
  perform update_business(b.name, b.currency, b.timezone, 0, 'HAIR1');
  assert (select shop_code from businesses where id = b.id) = b.shop_code, 'owner cannot change the code any more';
  -- a new salon in the UAE gets an AE code (made by a separate owner so later tests are unaffected)
  insert into auth.users(id, email) values ('00000000-0000-0000-0000-0000000000c1', 'gulf@example.com') on conflict do nothing;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
  v_new := create_business('Gulf Cuts', 'Owner', 'AED', 'Asia/Dubai', 'AE');
  v_code := (select shop_code from businesses where id = v_new);
  assert v_code ~ '^AE[0-9]{4}$', 'UAE code format: ' || v_code;
  assert (select country from businesses where id = v_new) = 'AE';
  -- the old 4-argument call (older app versions) guesses Qatar from the time zone
  v_new := create_business('Doha Cuts', 'Owner', 'QAR', 'Asia/Qatar');
  assert (select shop_code from businesses where id = v_new) ~ '^QA[0-9]{4}$', 'Qatar code from old call';
  -- only the admin can give a new code
  begin
    perform admin_assign_shop_code(b.id);
    raise exception 'owner could assign a code';
  exception when others then
    assert sqlerrm like 'Only the platform admin%', sqlerrm;
  end;
  insert into platform_admins(user_id) values ('00000000-0000-0000-0000-0000000000ad') on conflict do nothing;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ad', true);
  v_code := admin_assign_shop_code(b.id, 'SA');
  assert v_code ~ '^SA[0-9]{4}$', 'admin code format: ' || v_code;
  j := shop_for_code(lower(v_code));
  assert j->>'login_key' = b.login_key, 'login_key must survive code change';
  delete from platform_admins where user_id = '00000000-0000-0000-0000-0000000000ad';
  raise notice 'SHOP CODE TESTS PASSED';
end $$;
\echo SHOP CODE TESTS PASSED

-- Subscriptions: grace keeps working, expired/suspended is read-only, admin functions are admin-only.
do $$
declare b businesses; owner uuid; ok boolean;
begin
  select * into b from businesses order by created_at limit 1;
  owner := (select user_id from employees where business_id = b.id and role = 'owner' limit 1);
  perform set_config('request.jwt.claim.sub', owner::text, true);
  assert (my_subscription()->>'state') = 'active';
  assert (my_subscription()->>'is_admin')::boolean = false;
  begin perform admin_list_shops(); raise exception 'non-admin listed shops';
  exception when others then assert sqlerrm like 'Only the platform admin%', sqlerrm; end;

  insert into platform_admins(user_id) values (owner);
  perform admin_set_subscription(b.id, 'active', (now() at time zone b.timezone)::date - 3, 7, '{"reports": false}'::jsonb, 'test');
  assert (my_subscription()->>'state') = 'grace', my_subscription()::text;
  assert (my_subscription()->'features'->>'reports') = 'false';
  perform record_sale(jsonb_build_object('id', gen_random_uuid(),
    'items', jsonb_build_array(jsonb_build_object('service_id', (select id from services where business_id = b.id limit 1)))));

  perform admin_set_subscription(b.id, 'active', (now() at time zone b.timezone)::date - 30, 7, null, null);
  assert (my_subscription()->>'state') = 'expired';
  ok := false;
  begin
    perform record_sale(jsonb_build_object('id', gen_random_uuid(),
      'items', jsonb_build_array(jsonb_build_object('service_id', (select id from services where business_id = b.id limit 1)))));
  exception when others then ok := sqlerrm like 'SUBSCRIPTION_INACTIVE%'; end;
  assert ok, 'expired shop must be read-only';
  assert (select count(*) from sales where business_id = b.id) > 0, 'data still readable';

  perform admin_set_subscription(b.id, 'suspended', null, null, null, null);
  assert (my_subscription()->>'state') = 'suspended';
  perform admin_set_subscription(b.id, 'active', null, null, '{}'::jsonb, null);
  assert (my_subscription()->>'state') = 'active';
  delete from platform_admins;
  raise notice 'SUBSCRIPTION TESTS PASSED';
end $$;
\echo SUBSCRIPTION TESTS PASSED

-- MULTI-SALON TESTS -----------------------------------------------------
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
select id as biz1 from businesses \gset
select pg_temp.assert((select count(*) from my_businesses()) = 1, 'one salon to start');
select public.create_business('Second Cuts', 'Olivia Owner', 'qar', 'Asia/Qatar') as biz2 \gset
select pg_temp.assert(my_business_id() = :'biz2', 'new salon becomes active');
select pg_temp.assert((select count(*) from my_businesses()) = 2, 'owner sees two salons');
select pg_temp.assert((select count(*) from businesses) = 1 and (select name from businesses) = 'Second Cuts', 'RLS shows only the active salon');
select pg_temp.assert((select count(*) from sales) = 0, 'no sales leak from the first salon');
select pg_temp.assert((select count(*) from services) = 8, 'second salon has its own services');
select public.record_sale(jsonb_build_object('id', gen_random_uuid(),
  'items', jsonb_build_array(jsonb_build_object('service_id', (select id from services where name = 'Beard Trim')))));
select public.set_active_business(:'biz1');
select pg_temp.assert(my_business_id() = :'biz1', 'switched back');
select pg_temp.assert((select name from businesses) = 'Test Cuts', 'first salon visible again');
select pg_temp.assert((select count(*) from sales where business_id = :'biz2') = 0, 'second salon sales hidden');
select pg_temp.assert((select count(*) from owner_overview(current_date - 400, current_date + 1)) = 2, 'overview lists both salons');
select pg_temp.assert((select transactions from owner_overview(current_date - 400, current_date + 1) where business_id = :'biz2') = 1, 'overview counts second salon sale');
-- a device can ask for a salon with the x-salon-id header, whatever the last choice was
select set_config('request.headers', json_build_object('x-salon-id', :'biz2')::text, false);
select pg_temp.assert(my_business_id() = :'biz2', 'header picks the salon');
select pg_temp.assert((select name from businesses) = 'Second Cuts', 'header salon visible');
select set_config('request.headers', '{"x-salon-id":"00000000-0000-0000-0000-000000000999"}', false);
select pg_temp.assert(my_business_id() = :'biz1', 'unknown header falls back to the saved choice');
select set_config('request.headers', '', false);
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
set role authenticated;
select pg_temp.expect_error($$select public.create_business('Mine','x')$$, 'Staff accounts cannot');
select pg_temp.expect_error(format('select public.set_active_business(%L)', :'biz2'), 'not the owner');
select pg_temp.assert((select count(*) from owner_overview(current_date - 400, current_date + 1)) = 0, 'staff see no overview');
select pg_temp.assert((select count(*) from my_businesses()) = 0, 'staff have no salon list');
reset role;
\echo MULTI-SALON TESTS PASSED

-- SALON LOGO TESTS --------------------------------------------------------
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
select public.set_business_logo(:'biz1', 'https://x.supabase.co/storage/v1/object/public/salon-logos/' || :'biz1' || '/logo.png');
select pg_temp.assert((select logo_url from businesses) like '%salon-logos%', 'owner sets logo');
select pg_temp.expect_error(format('select public.set_business_logo(%L, %L)', :'biz1', 'https://evil.example/x.png'), 'uploaded through the app');
select pg_temp.assert(public.owns_salon_folder(:'biz2' || '/a.png'), 'owner owns second salon folder');
select public.set_business_logo(:'biz1', null);
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
set role authenticated;
select pg_temp.expect_error(format('select public.set_business_logo(%L, null)', :'biz1'), 'Only the salon owner');
select pg_temp.assert(not public.owns_salon_folder(:'biz1' || '/a.png'), 'staff cannot upload logos');
reset role;
\echo SALON LOGO TESTS PASSED

-- ADMIN SERVICE LOADING TESTS ---------------------------------------------
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
select pg_temp.expect_error(format('select public.admin_save_services(%L, %L)', :'biz2', '[]'), 'Only the platform admin');
reset role;
insert into platform_admins(user_id) values ('00000000-0000-0000-0000-00000000000b');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
set role authenticated;
select pg_temp.assert(public.admin_save_services(:'biz2',
  '[{"name":"Fade","price":35},{"name":"Kids cut","price":0},{"name":"FADE","price":40}]') = 3, 'admin saves services');
select pg_temp.assert((select count(*) from public.admin_list_services(:'biz2') where lower(name) = 'fade') = 1, 'same name updates, no duplicate');
select pg_temp.assert((select price from public.admin_list_services(:'biz2') where name = 'Fade') = 40, 'price updated');
select pg_temp.expect_error(format('select public.admin_save_services(%L, %L)', :'biz2', '[{"name":"X","price":-1}]'), 'zero or more');
reset role;
delete from platform_admins;
\echo ADMIN SERVICE LOADING TESTS PASSED

-- ADMIN DETAIL TESTS --------------------------------------------------------
reset role;
insert into platform_admins(user_id) values ('00000000-0000-0000-0000-00000000000b');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
set role authenticated;
select public.admin_set_shop_info(:'biz1', 100, '+974 6644-3939');
select pg_temp.assert((select monthly_fee from public.admin_list_shops() where id = :'biz1') = 100, 'fee set');
select pg_temp.assert((select contact_phone from public.admin_list_shops() where id = :'biz1') = '+974 66443939', 'phone cleaned');
select public.admin_record_payment(:'biz1', current_date, 300, 'cash', 3, 'three months');
select pg_temp.assert((select paid_until from public.admin_list_shops() where id = :'biz1') = (current_date + interval '3 months')::date, 'payment extends 3 months');
select pg_temp.assert((select paid_this_month from public.admin_list_shops() where id = :'biz1') = 300, 'paid this month');
select pg_temp.assert((select count(*) from public.admin_list_payments(:'biz1')) = 1, 'payment listed');
select pg_temp.assert((select count(*) from public.admin_shop_staff(:'biz1')) >= 2, 'staff listed');
select pg_temp.assert((select owner_name from public.admin_list_shops() where id = :'biz1') is not null, 'owner name');
select count(*) from public.admin_unfinished_signups();
select pg_temp.expect_error($$select public.subscription_payments_direct()$$, 'does not exist');
reset role;
delete from platform_admins;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set role authenticated;
select pg_temp.expect_error($$select * from public.admin_list_payments()$$, 'Only the platform admin');
select pg_temp.expect_error($$select * from public.subscription_payments$$, 'permission denied');
select public.set_business_phone(:'biz1', '55512345');
reset role;
select pg_temp.assert((select contact_phone from businesses where id = :'biz1') = '55512345', 'owner sets phone');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
set role authenticated;
select pg_temp.expect_error(format('select public.set_business_phone(%L, %L)', :'biz1', '1'), 'Only the salon owner');
reset role;
\echo ADMIN DETAIL TESTS PASSED

-- FREE TRIAL AND ADMIN LIST TESTS ------------------------------------------
reset role;
insert into auth.users(id, email) values ('00000000-0000-0000-0000-0000000000e1', 'trial.owner@example.com'),
  ('00000000-0000-0000-0000-0000000000e2', 'second.admin@example.com') on conflict do nothing;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
set role authenticated;
select public.create_business('Trial Salon', 'Tina', 'QAR', 'Asia/Qatar', 'QA') as trial_biz \gset
reset role;
select pg_temp.assert((select trial and grace_days = 0 and paid_until = (now() at time zone 'Asia/Qatar')::date + 7 from businesses where id = :'trial_biz'), 'new salon gets a 7-day trial');
select pg_temp.assert((select public.subscription_state(b) from businesses b where id = :'trial_biz') = 'active', 'trial is active');
select pg_temp.assert((select count(*) from businesses where trial and id <> :'trial_biz' and name in ('Royal Cuts', 'Second Shop')) = 0, 'other salons untouched');
-- trial ends
update businesses set paid_until = current_date - 1 where id = :'trial_biz';
select pg_temp.assert((select public.subscription_state(b) from businesses b where id = :'trial_biz') = 'expired', 'ended trial is blocked straight away');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
set role authenticated;
select pg_temp.assert((public.my_subscription()->>'trial')::boolean, 'owner sees trial flag');
reset role;
-- admin activates with a payment: trial over, months start today
insert into platform_admins(user_id) values ('00000000-0000-0000-0000-00000000000b');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
set role authenticated;
select pg_temp.assert((select trial from public.admin_list_shops() where id = :'trial_biz'), 'admin list shows trial');
select public.admin_record_payment(:'trial_biz', current_date, 100, 'cash', 1, null);
select pg_temp.assert((select not trial and paid_until = (current_date + interval '1 month')::date and grace_days = 7 from public.admin_list_shops() where id = :'trial_biz'), 'payment ends trial');
-- admins
select pg_temp.expect_error($$select public.admin_add_admin('nobody@example.com')$$, 'NO_ACCOUNT');
select public.admin_add_admin('  Second.Admin@example.com ');
select pg_temp.assert((select count(*) from public.admin_list_admins()) = 2, 'two admins');
select pg_temp.assert((select is_me from public.admin_list_admins() where user_id = '00000000-0000-0000-0000-00000000000b'), 'is_me');
select pg_temp.expect_error($$select public.admin_remove_admin('00000000-0000-0000-0000-00000000000b')$$, 'your own');
select public.admin_remove_admin('00000000-0000-0000-0000-0000000000e2');
select pg_temp.assert((select count(*) from public.admin_list_admins()) = 1, 'admin removed');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
set role authenticated;
select pg_temp.expect_error($$select public.admin_add_admin('trial.owner@example.com')$$, 'Only the platform admin');
reset role;
delete from platform_admins;
\echo TRIAL AND ADMIN TESTS PASSED

-- ACTIVITY LOG TESTS
do $$
declare n int; r record;
begin
  perform public.log_app_install('device-test-0001', 'android', '1.0.70');
  perform public.log_app_install('device-test-0001', 'android', '1.0.70');
  select count(*) into n from public.platform_events where kind = 'install' and device_id = 'device-test-0001';
  if n <> 1 then raise exception 'install should be logged once, got %', n; end if;
  perform public.log_app_install('x', 'android', '1');
  select count(*) into n from public.platform_events where device_id = 'x';
  if n <> 0 then raise exception 'short device id should be ignored'; end if;
  insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000a0e1', 'newowner@example.com');
  insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000a0e2', 'abc@staff.salon-app.local');
  select count(*) into n from public.platform_events where kind = 'signup' and details->>'email' = 'newowner@example.com';
  if n <> 1 then raise exception 'owner sign-up expected, got %', n; end if;
  select count(*) into n from public.platform_events where kind = 'signup' and details->>'email' like '%@staff.salon-app.local';
  if n <> 0 then raise exception 'staff logins should not be logged'; end if;
  select count(*) into n from public.platform_events where kind = 'salon';
  if n < 1 then raise exception 'salon created events expected from earlier tests'; end if;
  select public.platform_event_info(e) as i into r from public.platform_events e where kind = 'salon' order by id limit 1;
  if r.i->>'salon' is null or r.i->>'shop_code' is null then raise exception 'salon info missing: %', r.i; end if;
  begin
    perform public.alert_event_for_email(1, 'wrong');
    raise exception 'wrong secret should fail';
  exception when insufficient_privilege then null;
  end;
end $$;
\echo ACTIVITY LOG TESTS PASSED
