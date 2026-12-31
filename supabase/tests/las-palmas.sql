-- Checks the las_palmas package on a throwaway Postgres: scripts/test-db.sh runs it.
do $$
declare
  k text := repeat('k', 32); tz text := 'America/Tijuana'; b las_palmas.bookings; c text; n int;
  d date := (now() at time zone 'America/Tijuana')::date + 2;
  t timestamptz := (d + time '10:00') at time zone tz;
begin
  update las_palmas.club_booking_settings set staff_key_hash = encode(sha256(convert_to(k, 'UTF8')), 'hex');
  set local role las_palmas_web;
  b := las_palmas.request_hold(1, t, 'Ana Ruiz', '646 123 4567', 'key-00000001');
  assert b.status = 'confirmed' and b.hold_expires_at is null, 'FAIL a web booking is confirmed at once';
  begin perform las_palmas.request_hold(1, t, 'Eva Paz', '6461110000', 'key-00000002'); assert false, 'FAIL double booking';
  exception when exclusion_violation then null; end;
  perform las_palmas.request_hold(2, t, 'Ana Ruiz', '6461234567', 'key-00000003');
  perform las_palmas.request_hold(3, t, 'Ana Ruiz', '6461234567', 'key-00000004');
  begin perform las_palmas.request_hold(4, t, 'Ana Ruiz', '6461234567', 'key-00000005'); assert false, 'FAIL fourth open booking';
  exception when sqlstate 'P0429' then null; end;
  begin perform * from las_palmas.staff_bookings(repeat('x', 32), t, t + interval '1 day'); assert false, 'FAIL wrong key reads names';
  exception when insufficient_privilege then null; end;
  begin perform contact_name from las_palmas.bookings; assert false, 'FAIL web role reads the table';
  exception when insufficient_privilege then null; end;
  c := las_palmas.staff_block(k, 5, t, 'Mostrador');
  begin perform las_palmas.staff_block(k, 1, t, ''); assert false, 'FAIL block over a booking';
  exception when exclusion_violation then null; end;
  begin perform las_palmas.request_hold(5, t, 'Eva Paz', '6461110000', 'key-00000006'); assert false, 'FAIL booking over a block';
  exception when exclusion_violation then null; end;
  select count(*) into n from las_palmas.staff_bookings(k, t, t + interval '1 hour');
  assert n = 4, 'FAIL staff list';
  assert las_palmas.staff_cancel(k, b.code) and not las_palmas.staff_cancel(k, b.code), 'FAIL cancel';
  b := las_palmas.request_hold(1, t, 'Eva Paz', '6461110000', 'key-00000007');
  assert b.status = 'confirmed', 'FAIL a cancelled court is free again';
  reset role;
  perform las_palmas.expire_holds();
  assert (select status from las_palmas.bookings where id = b.id) = 'confirmed', 'FAIL the cleaner leaves confirmed bookings alone';
  -- the schedule: 60, 90 and 120 minutes, every half hour, done by 22:30
  b := las_palmas.request_hold(7, (d + time '21:30') at time zone tz, 'Eva Paz', '6463330000', 'key-00000009', null, 60);
  assert upper(b.during) - lower(b.during) = interval '60 minutes', 'FAIL a 60 minute game';
  begin perform las_palmas.request_hold(8, (d + time '21:30') at time zone tz, 'Eva Paz', '6463330000', 'key-00000010', null, 90); assert false, 'FAIL past the last hour';
  exception when sqlstate '22023' then null; end;
  begin perform las_palmas.request_hold(8, t, 'Eva Paz', '6463330000', 'key-00000011', null, 75); assert false, 'FAIL odd length';
  exception when sqlstate '22023' then null; end;
  begin perform las_palmas.request_hold(9, t, 'Eva Paz', '6463330000', 'key-00000014', null, 90); assert false, 'FAIL long game on the 1 v 1';
  exception when invalid_parameter_value then null; end;
  perform las_palmas.request_hold(8, t + interval '30 minutes', 'Eva Paz', '6463330000', 'key-00000012', null, 120);
  begin perform las_palmas.request_hold(8, t + interval '2 hours', 'Leo Mar', '6462220000', 'key-00000013', null, 60); assert false, 'FAIL overlap across lengths';
  exception when exclusion_violation then null; end;
  update las_palmas.club_booking_settings set auto_confirm = false;
  b := las_palmas.request_hold(6, t, 'Leo Mar', '6462220000', 'key-00000008');
  assert b.status = 'held' and b.hold_expires_at is not null, 'FAIL holds still work when auto_confirm is off';
  -- card payment: a hold with a price, confirmed only when paid, never twice, refunded when the court is gone
  update las_palmas.club_booking_settings set auto_confirm = true, pay_online = true;
  set local role las_palmas_web;
  b := las_palmas.request_hold(9, t + interval '5 hours', 'Leo Mar', '6465550000', 'key-00000020', null, 60);
  assert b.status = 'held' and b.price_mxn = 450 and b.hold_expires_at > now() + interval '31 minutes', 'FAIL a paid booking starts held';
  perform las_palmas.payment_attach(b.id, 'cs_1');
  assert las_palmas.payment_session(b.id) = 'cs_1', 'FAIL session kept';
  assert las_palmas.payment_done(b.id, 'cs_1', 1, 'pi_1') ->> 'result' = 'refund', 'FAIL a wrong amount confirms';
  assert las_palmas.payment_done(b.id, 'cs_1', 450, 'pi_1') ->> 'result' = 'confirmed', 'FAIL paid is confirmed';
  assert las_palmas.payment_done(b.id, 'cs_1', 450, 'pi_1') ->> 'result' = 'already', 'FAIL paid twice';
  perform las_palmas.payment_release(b.id);
  assert (las_palmas.payment_done(b.id, 'cs_1', 450, 'pi_1') ->> 'result') = 'already', 'FAIL a paid court is released';
  b := las_palmas.request_hold(8, t + interval '5 hours', 'Leo Mar', '6465550000', 'key-00000021', null, 120);
  assert b.price_mxn = 600, 'FAIL price of 120 minutes';
  perform las_palmas.payment_release(b.id);
  assert las_palmas.payment_done(b.id, 'cs_2', 600, 'pi_2') ->> 'result' = 'refund', 'FAIL a released court is refunded';
  assert las_palmas.staff_block(k, 8, t + interval '5 hours', 'Mostrador', 60) is not null, 'FAIL a released court is free';
  reset role;
  raise notice 'ALL las_palmas checks passed';
end $$;
