-- The club's real schedule (the owner's picture, December 30, 2026) and the notice by email.
-- Games of 60, 90 or 120 minutes start every half hour from 6:00 and end by 22:30 (play_until), even
-- where the club itself closes later. slot_minutes is now only the length offered first.
-- staff_email is where new bookings are announced. It is private: set it by hand, never in this file.

alter table las_palmas.club_booking_settings
  add column durations int[] not null default '{60,90,120}' check (cardinality(durations) > 0),
  add column play_until time not null default '22:30',
  add column staff_email text;

update las_palmas.club_booking_settings
   set slot_minutes = 60,
       slot_starts = (select array_agg(time '06:00' + make_interval(mins => 30 * i) order by i) from generate_series(0, 31) i);

-- a new argument means a new function, so the old ones go first
drop function las_palmas.request_hold(int, timestamptz, text, text, text, text);
drop function las_palmas.staff_block(text, int, timestamptz, text);

create function las_palmas.request_hold(
  p_court_number int, p_start timestamptz, p_name text, p_phone text,
  p_idempotency_key text, p_ip_hash text default null, p_minutes int default 90
) returns las_palmas.bookings
language plpgsql volatile security definer set search_path = '' as $$
declare
  s las_palmas.club_booking_settings;
  cc las_palmas.club_courts;
  h las_palmas.club_hours;
  r las_palmas.bookings;
  local_start timestamp;
  t1 timestamptz;
  phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  nm text := btrim(coalesce(p_name, ''));
begin
  if p_idempotency_key is null or length(p_idempotency_key) not between 8 and 80 then
    raise exception 'invalid idempotency key' using errcode = '22023';
  end if;
  select * into r from las_palmas.bookings where idempotency_key = p_idempotency_key;
  if found then return r; end if;

  select * into s from las_palmas.club_booking_settings limit 1;
  if not found then raise exception 'booking is not configured' using errcode = '55000'; end if;
  if length(nm) not between 2 and 80 then raise exception 'invalid name' using errcode = '22023'; end if;
  if length(phone) not between 10 and 13 then raise exception 'invalid phone' using errcode = '22023'; end if;

  select * into cc from las_palmas.club_courts where club_id = s.club_id and number = p_court_number and active;
  if not found then raise exception 'unknown court' using errcode = '22023'; end if;

  local_start := p_start at time zone s.timezone;
  if not (local_start::time = any (s.slot_starts)) or date_trunc('minute', local_start) <> local_start then
    raise exception 'not a bookable slot' using errcode = '22023';
  end if;
  -- the 1 v 1 court is only for the shortest game
  if p_minutes is null or not (p_minutes = any (s.durations)) or (cc.singles and p_minutes <> s.slot_minutes) then
    raise exception 'not a bookable length' using errcode = '22023';
  end if;
  t1 := p_start + make_interval(mins => p_minutes);
  if p_start < now() + make_interval(mins => s.lead_minutes)
     or p_start > now() + make_interval(days => s.days_ahead + 1) then
    raise exception 'outside the booking window' using errcode = '22023';
  end if;
  select * into h from las_palmas.club_hours where club_id = s.club_id and weekday = extract(dow from local_start)::int;
  if not found or local_start::time < h.opens
     or local_start + make_interval(mins => p_minutes) > local_start::date + least(h.closes, s.play_until) then
    raise exception 'club is closed then' using errcode = '22023';
  end if;
  if exists (select 1 from las_palmas.club_closures x
              where (x.club_court_id = cc.id or (x.club_court_id is null and x.club_id = cc.club_id))
                and x.during && tstzrange(p_start, t1)) then
    raise exception 'slot taken' using errcode = '23P01';
  end if;

  -- an open booking is one still to be played: three at a time per phone
  if (select count(*) from las_palmas.bookings
       where contact_phone = phone and source = 'web' and upper(during) > now()
         and (status = 'confirmed' or (status = 'held' and hold_expires_at > now()))) >= 3 then
    raise exception 'too many open bookings for this phone' using errcode = 'P0429';
  end if;
  if p_ip_hash is not null and (select count(*) from las_palmas.bookings
       where requester_ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 6 then
    raise exception 'too many requests' using errcode = 'P0429';
  end if;

  -- lapsed holds on this court must not block the exclusion constraint
  update las_palmas.bookings
     set status = 'cancelled', cancelled_at = now(), hold_expires_at = null
   where club_court_id = cc.id and status = 'held' and hold_expires_at <= now();

  insert into las_palmas.bookings (club_court_id, during, status, source, contact_name, contact_phone,
                               hold_expires_at, idempotency_key, code, requester_ip_hash)
  values (cc.id, tstzrange(p_start, t1), case when s.auto_confirm then 'confirmed' else 'held' end, 'web', nm, phone,
          case when s.auto_confirm then null else now() + make_interval(mins => s.hold_minutes) end, p_idempotency_key,
          'LP-' || upper(substr(md5(random()::text || clock_timestamp()::text || p_idempotency_key), 1, 6)),
          p_ip_hash)
  returning * into r;
  return r;
exception
  when unique_violation then
    -- a concurrent retry with the same key won the race
    select * into r from las_palmas.bookings where idempotency_key = p_idempotency_key;
    if found then return r; end if;
    raise;
end $$;

create function las_palmas.staff_block(p_key text, p_court_number int, p_start timestamptz, p_name text, p_minutes int default 90) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  s las_palmas.club_booking_settings;
  court uuid;
  c text := 'LP-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
begin
  perform las_palmas.check_staff(p_key);
  select * into s from las_palmas.club_booking_settings limit 1;
  select id into court from las_palmas.club_courts where club_id = s.club_id and number = p_court_number and active;
  if court is null then raise exception 'unknown court' using errcode = '22023'; end if;
  if p_minutes is null or not (p_minutes = any (s.durations)) then raise exception 'not a bookable length' using errcode = '22023'; end if;
  if p_start < now() - interval '1 day' or p_start > now() + interval '60 days' then
    raise exception 'outside the booking window' using errcode = '22023';
  end if;
  perform las_palmas.expire_holds();
  insert into las_palmas.bookings (club_court_id, during, status, source, contact_name, code)
  values (court, tstzrange(p_start, p_start + make_interval(mins => p_minutes)), 'confirmed', 'walk_in',
          nullif(left(btrim(coalesce(p_name, '')), 80), ''), c);
  return c;
end $$;

create or replace function las_palmas.next_free_slot(p_from timestamptz default now(), p_days int default null)
returns table (slot_start timestamptz, slot_end timestamptz, court_numbers int[])
language plpgsql stable security definer set search_path = '' as $$
declare
  s las_palmas.club_booking_settings;
  h las_palmas.club_hours;
  d date;
  st time;
  t0 timestamptz;
  t1 timestamptz;
  free int[];
  first_day date;
begin
  select * into s from las_palmas.club_booking_settings limit 1;
  if not found then return; end if;
  first_day := (greatest(p_from, now()) at time zone s.timezone)::date;
  for i in 0 .. least(coalesce(p_days, s.days_ahead), s.days_ahead) - 1 loop
    d := first_day + i;
    select * into h from las_palmas.club_hours where club_id = s.club_id and weekday = extract(dow from d)::int;
    continue when not found;
    foreach st in array (select array_agg(x order by x) from unnest(s.slot_starts) x) loop
      t0 := (d + st) at time zone s.timezone;
      t1 := t0 + make_interval(mins => s.slot_minutes);
      continue when st < h.opens
                 or (d + st + make_interval(mins => s.slot_minutes)) > (d + least(h.closes, s.play_until))
                 or t0 < greatest(p_from, now()) + make_interval(mins => s.lead_minutes);
      select array_agg(cc.number order by cc.singles, coalesce(cc.walk_order, cc.number))
        into free
        from las_palmas.club_courts cc
       where cc.club_id = s.club_id and cc.active and las_palmas.court_is_free(cc.id, t0, t1);
      if free is not null then
        slot_start := t0; slot_end := t1; court_numbers := free;
        return next;
        return;
      end if;
    end loop;
  end loop;
end $$;

create function las_palmas.staff_email() returns text
language sql stable security definer set search_path = '' as $$
  select staff_email from las_palmas.club_booking_settings limit 1
$$;

revoke all on all functions in schema las_palmas from public, anon, authenticated;
grant execute on function
  las_palmas.request_hold(int, timestamptz, text, text, text, text, int),
  las_palmas.staff_block(text, int, timestamptz, text, int),
  las_palmas.staff_email()
to las_palmas_web;
