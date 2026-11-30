-- Website v2 checks: anonymous holds, availability, next free slot, events, products.
-- Same style as 10_invariants.sql: every check asserts, everything is rolled back.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;

create function pg_temp.run_as(r text, u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  execute format('set local role %I', r);
end $$;

create function pg_temp.expect_fail(label text, stmt text, pattern text, r text default null, u uuid default null)
returns void language plpgsql as $$
begin
  begin
    if r is not null then perform pg_temp.run_as(r, u); end if;
    execute stmt;
    raise exception 'unexpected success' using errcode = 'P0099';
  exception when others then
    if sqlstate = 'P0099' then raise exception 'FAIL [%]: expected /%/, but the statement succeeded', label, pattern; end if;
    if sqlerrm !~* pattern then raise exception 'FAIL [%]: got "%", expected /%/', label, sqlerrm, pattern; end if;
  end;
  raise notice 'PASS %', label;
end $$;

create function pg_temp.expect_value(label text, query text, expected text, r text default null, u uuid default null)
returns void language plpgsql as $$
declare got text;
begin
  begin
    if r is not null then perform pg_temp.run_as(r, u); end if;
    execute query into got;
    raise exception 'done' using errcode = 'P0098';
  exception when sqlstate 'P0098' then null;
  end;
  if got is distinct from expected then raise exception 'FAIL [%]: got %, expected %', label, coalesce(got, 'NULL'), expected; end if;
  raise notice 'PASS %', label;
end $$;

-- ---------- fixture ----------
insert into auth.users (id) values
  ('a0000000-0000-0000-0000-00000000000a'),  -- owner
  ('a0000000-0000-0000-0000-00000000000b'),  -- staff member
  ('a0000000-0000-0000-0000-00000000000c');  -- outsider

create temp table fx as select public.seed_las_palmas('a0000000-0000-0000-0000-00000000000a') as club;
insert into public.club_staff (club_id, user_id) select club, 'a0000000-0000-0000-0000-00000000000b' from fx;
update public.club_booking_settings set lead_minutes = 0;
-- tomorrow 10:00 at the club, and 10:15 (off the grid)
create temp table t as
select ((now() at time zone 'America/Tijuana')::date + 1 + time '10:00') at time zone 'America/Tijuana' as t0,
       ((now() at time zone 'America/Tijuana')::date + 1 + time '10:15') at time zone 'America/Tijuana' as off_grid;
grant select on fx, t to anon, authenticated, service_role;

-- ---------- holds ----------
select pg_temp.expect_fail('anon cannot call request_hold directly',
  $$ select public.request_hold(1, (select t0 from t), 'Ana', '6461234567', 'key-anon-0001') $$,
  'permission denied', 'anon');
select pg_temp.expect_fail('signed-in users cannot call request_hold directly either',
  $$ select public.request_hold(1, (select t0 from t), 'Ana', '6461234567', 'key-auth-0001') $$,
  'permission denied', 'authenticated', 'a0000000-0000-0000-0000-00000000000c');

select pg_temp.expect_value('service role places a hold with a code and a 15-minute expiry',
  $$ select (r).status || ' ' || ((r).code like 'LP-%') || ' ' || ((r).hold_expires_at between now() + interval '14 min' and now() + interval '16 min')
       from (select public.request_hold(1, (select t0 from t), 'Ana Ruiz', '646 123 4567', 'key-hold-0001') r) x $$,
  'held true true', 'service_role');
-- keep it for the rest of the run
select public.request_hold(1, (select t0 from t), 'Ana Ruiz', '646 123 4567', 'key-hold-0001');

select pg_temp.expect_value('same idempotency key returns the same booking',
  $$ select count(distinct id)::text from (
       select (public.request_hold(1, (select t0 from t), 'Ana Ruiz', '6461234567', 'key-hold-0001')).id
       union all select id from public.bookings where idempotency_key = 'key-hold-0001') x $$,
  '1', 'service_role');

select pg_temp.expect_value('phone is stored as digits only',
  $$ select contact_phone from public.bookings where idempotency_key = 'key-hold-0001' $$, '6461234567');

select pg_temp.expect_fail('a second hold on the same court and slot is refused (409)',
  $$ select public.request_hold(1, (select t0 from t), 'Beto', '6469999999', 'key-hold-0002') $$,
  'bookings_no_overlap|exclusion', 'service_role');
select pg_temp.expect_fail('slots off the grid are refused',
  $$ select public.request_hold(2, (select off_grid from t), 'Beto', '6469999999', 'key-hold-0003') $$,
  'not a bookable slot', 'service_role');
select pg_temp.expect_fail('slots beyond the booking window are refused',
  $$ select public.request_hold(2, (select t0 + interval '30 days' from t), 'Beto', '6469999999', 'key-hold-0004') $$,
  'outside the booking window', 'service_role');
select pg_temp.expect_fail('past slots are refused',
  $$ select public.request_hold(2, (select t0 - interval '3 days' from t), 'Beto', '6469999999', 'key-hold-0005') $$,
  'outside the booking window', 'service_role');
select pg_temp.expect_fail('a short phone number is refused',
  $$ select public.request_hold(2, (select t0 from t), 'Beto', '646', 'key-hold-0006') $$,
  'invalid phone', 'service_role');
select pg_temp.expect_fail('an unknown court is refused',
  $$ select public.request_hold(12, (select t0 from t), 'Beto', '6469999999', 'key-hold-0007') $$,
  'unknown court', 'service_role');

select public.request_hold(2, (select t0 from t), 'Ana Ruiz', '6461234567', 'key-hold-0008');
select pg_temp.expect_fail('a third open hold for the same phone is refused',
  $$ select public.request_hold(3, (select t0 from t), 'Ana Ruiz', '6461234567', 'key-hold-0009') $$,
  'too many open holds', 'service_role');

-- ---------- what the public can see ----------
select pg_temp.expect_value('anon sees no booking rows (no names or phones)',
  $$ select count(*)::text from public.bookings $$, '0', 'anon');
select pg_temp.expect_fail('the old availability view is gone',
  $$ select * from public.court_availability $$, 'does not exist|syntax', 'anon');
select pg_temp.expect_value('anon availability shows the held courts at that time, nothing more',
  $$ select string_agg(court_number::text || ':' || status, ',' order by court_number)
       from public.court_availability((select t0 from t), (select t0 + interval '90 min' from t)) $$,
  '1:held,2:held', 'anon');
select pg_temp.expect_value('availability refuses windows longer than a month',
  $$ select count(*)::text from public.court_availability(now(), now() + interval '90 days') $$, '0', 'anon');

select pg_temp.expect_value('next free slot: held courts are skipped, doubles first, nearest first',
  $$ select (slot_start = (select t0 from t))::text || ' ' || court_numbers::text from public.next_free_slot((select t0 from t)) $$,
  'true {3,7,4,5,6,8,9}', 'anon');

-- a lapsed hold frees the court at once, and the slot can be held again
update public.bookings set hold_expires_at = now() - interval '1 minute' where idempotency_key = 'key-hold-0001';
select pg_temp.expect_value('a lapsed hold no longer shows as taken',
  $$ select string_agg(court_number::text, ',') from public.court_availability((select t0 from t), (select t0 + interval '90 min' from t)) $$,
  '2', 'anon');
select pg_temp.expect_value('a lapsed hold does not block a new one',
  $$ select (public.request_hold(1, (select t0 from t), 'Carla', '6465550000', 'key-hold-0010')).status $$,
  'held', 'service_role');
select pg_temp.expect_value('expire_holds sweeps lapsed holds',
  $$ select public.expire_holds()::text $$, '1', 'service_role');

-- closures act as taken
insert into public.club_closures (club_id, during, reason)
select club, tstzrange((select t0 from t), (select t0 + interval '90 min' from t)), 'mantenimiento' from fx;
select pg_temp.expect_value('next free slot skips a closed slot',
  $$ select (slot_start > (select t0 from t))::text from public.next_free_slot((select t0 from t)) $$, 'true', 'anon');
select pg_temp.expect_fail('holds are refused during a closure',
  $$ select public.request_hold(5, (select t0 from t), 'Dani', '6461112222', 'key-hold-0011') $$,
  'slot taken', 'service_role');

-- ---------- staff ----------
select pg_temp.expect_value('club staff see holds at their club',
  $$ select count(*)::text from public.bookings where status = 'held' $$, '2',
  'authenticated', 'a0000000-0000-0000-0000-00000000000b');
select pg_temp.expect_value('club staff can confirm a hold',
  $$ with u as (update public.bookings set status = 'confirmed', hold_expires_at = null
                 where idempotency_key = 'key-hold-0008' returning status) select status from u $$,
  'confirmed', 'authenticated', 'a0000000-0000-0000-0000-00000000000b');
select pg_temp.expect_value('an outsider sees no bookings',
  $$ select count(*)::text from public.bookings $$, '0', 'authenticated', 'a0000000-0000-0000-0000-00000000000c');

-- ---------- events & products ----------
select pg_temp.expect_value('club staff can publish an event',
  $$ with i as (insert into public.events (club_id, type, title, starts_at) select club, 'americano', 'Americano', now() + interval '2 days' from fx returning 1)
     select count(*)::text from i $$, '1', 'authenticated', 'a0000000-0000-0000-0000-00000000000b');
insert into public.events (club_id, type, title, starts_at, status)
select club, 'social', 'Visible', now() + interval '1 day', 'abierto' from fx
union all select club, 'social', 'Cancelado', now() + interval '1 day', 'cancelado' from fx;
select pg_temp.expect_value('anon sees published events, not cancelled ones',
  $$ select string_agg(title, ',') from public.events $$, 'Visible', 'anon');
select pg_temp.expect_fail('anon cannot add events',
  $$ insert into public.events (club_id, type, title, starts_at) select club, 'social', 'x', now() from fx $$,
  'row-level security', 'anon');
select pg_temp.expect_fail('an outsider cannot add events',
  $$ insert into public.events (club_id, type, title, starts_at) select club, 'social', 'x', now() from fx $$,
  'row-level security', 'authenticated', 'a0000000-0000-0000-0000-00000000000c');

update public.products set active = false where name = 'Mochila de pádel';
select pg_temp.expect_value('anon sees the active catalog only',
  $$ select count(*)::text from public.products $$, '7', 'anon');
select pg_temp.expect_value('an outsider cannot change prices',
  $$ with u as (update public.products set price_cents = 1 returning 1) select count(*)::text from u $$,
  '0', 'authenticated', 'a0000000-0000-0000-0000-00000000000c');
select pg_temp.expect_value('club staff can set a price',
  $$ with u as (update public.products set price_cents = 65000 where name = 'Gorras P' returning 1) select count(*)::text from u $$,
  '1', 'authenticated', 'a0000000-0000-0000-0000-00000000000b');
select pg_temp.expect_fail('nobody but postgres can run the seed',
  $$ select public.seed_las_palmas('a0000000-0000-0000-0000-00000000000c') $$,
  'permission denied', 'authenticated', 'a0000000-0000-0000-0000-00000000000c');

\echo 'ALL WEB V2 CHECKS PASSED'
rollback;
