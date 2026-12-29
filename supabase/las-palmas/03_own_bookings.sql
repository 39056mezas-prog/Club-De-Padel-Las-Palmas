-- Our own bookings, without Playtomic. Run after 01_schema.sql (and 02_club.sql on a new club).
--
-- 1. A web booking is confirmed at once, so nobody arrives to a court that was released.
--    Set auto_confirm = false to go back to holds that the club confirms by hand.
-- 2. The staff page (/recepcion) lists bookings, cancels them and blocks courts sold at the desk.
--    It needs the staff key. Only its hash is stored: README.md says how to set a new one.

alter table las_palmas.club_booking_settings
  add column auto_confirm boolean not null default true,
  add column staff_key_hash text;

create or replace function las_palmas.request_hold(
  p_court_number int, p_start timestamptz, p_name text, p_phone text,
  p_idempotency_key text, p_ip_hash text default null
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
  t1 := p_start + make_interval(mins => s.slot_minutes);
  if p_start < now() + make_interval(mins => s.lead_minutes)
     or p_start > now() + make_interval(days => s.days_ahead + 1) then
    raise exception 'outside the booking window' using errcode = '22023';
  end if;
  select * into h from las_palmas.club_hours where club_id = s.club_id and weekday = extract(dow from local_start)::int;
  if not found or local_start::time < h.opens
     or local_start + make_interval(mins => s.slot_minutes) > local_start::date + h.closes then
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

-- ---------- Staff ----------

create function las_palmas.check_staff(p_key text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from las_palmas.club_booking_settings
                  where staff_key_hash is not null and length(coalesce(p_key, '')) >= 20
                    and staff_key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')) then
    raise exception 'wrong staff key' using errcode = '42501';
  end if;
end $$;

create function las_palmas.staff_bookings(p_key text, p_from timestamptz, p_to timestamptz)
returns table (code text, court_number int, starts_at timestamptz, ends_at timestamptz,
               status text, source text, contact_name text, contact_phone text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform las_palmas.check_staff(p_key);
  return query
    select b.code, cc.number, lower(b.during), upper(b.during), b.status, b.source, b.contact_name, b.contact_phone, b.created_at
      from las_palmas.bookings b join las_palmas.club_courts cc on cc.id = b.club_court_id
     where b.during && tstzrange(p_from, p_to)
       and (b.status in ('confirmed','played') or (b.status = 'held' and b.hold_expires_at > now()))
     order by lower(b.during), cc.number;
end $$;

create function las_palmas.staff_cancel(p_key text, p_code text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform las_palmas.check_staff(p_key);
  update las_palmas.bookings set status = 'cancelled', cancelled_at = now(), hold_expires_at = null
   where code = p_code and status in ('held','confirmed');
  return found;
end $$;

-- A court sold at the desk or by phone. An overlap fails with 23P01, like any booking.
create function las_palmas.staff_block(p_key text, p_court_number int, p_start timestamptz, p_name text) returns text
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
  if p_start < now() - interval '1 day' or p_start > now() + interval '60 days' then
    raise exception 'outside the booking window' using errcode = '22023';
  end if;
  perform las_palmas.expire_holds();
  insert into las_palmas.bookings (club_court_id, during, status, source, contact_name, code)
  values (court, tstzrange(p_start, p_start + make_interval(mins => s.slot_minutes)), 'confirmed', 'walk_in',
          nullif(left(btrim(coalesce(p_name, '')), 80), ''), c);
  return c;
end $$;

revoke all on all functions in schema las_palmas from public, anon, authenticated;
grant execute on function
  las_palmas.staff_bookings(text, timestamptz, timestamptz),
  las_palmas.staff_cancel(text, text),
  las_palmas.staff_block(text, int, timestamptz, text)
to las_palmas_web;
