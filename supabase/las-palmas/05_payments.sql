-- Card payment with Stripe. Nothing changes for visitors until pay_online is true.
--
-- With pay_online, a web booking starts as a hold of 35 minutes with its price. Stripe's page closes after 31, so
-- a payment cannot arrive after the court went free. payment_done() confirms it. When the court can no longer be
-- given, it answers 'refund' and the edge function returns the money.
-- This file only adds: running it changes no booking.

alter table las_palmas.club_booking_settings add column pay_online boolean not null default false;

-- The same prices as COURT_PRICES in web/src/content/courts.ts: change both.
create table las_palmas.court_prices (
  singles boolean not null,
  minutes int not null,
  mxn int not null check (mxn > 0),
  primary key (singles, minutes)
);
alter table las_palmas.court_prices enable row level security;
insert into las_palmas.court_prices values (false, 60, 500), (false, 90, 580), (false, 120, 600), (true, 60, 450);

alter table las_palmas.bookings
  add column price_mxn int,
  add column payment_session text unique,
  add column payment_intent text,
  add column paid_at timestamptz;

create or replace function las_palmas.request_hold(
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
  price int;
  pays boolean;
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
  if s.pay_online then
    select mxn into price from las_palmas.court_prices where singles = cc.singles and minutes = p_minutes;
    if price is null then raise exception 'no price for this court and length' using errcode = '22023'; end if;
  end if;
  pays := price is not null;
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
                               hold_expires_at, idempotency_key, code, requester_ip_hash, price_mxn)
  values (cc.id, tstzrange(p_start, t1), case when s.auto_confirm and not pays then 'confirmed' else 'held' end, 'web', nm, phone,
          case when pays then now() + interval '35 minutes' when s.auto_confirm then null else now() + make_interval(mins => s.hold_minutes) end, p_idempotency_key,
          'LP-' || upper(substr(md5(random()::text || clock_timestamp()::text || p_idempotency_key), 1, 6)),
          p_ip_hash, price)
  returning * into r;
  return r;
exception
  when unique_violation then
    -- a concurrent retry with the same key won the race
    select * into r from las_palmas.bookings where idempotency_key = p_idempotency_key;
    if found then return r; end if;
    raise;
end $$;

-- Remembers which Stripe page belongs to a hold.
create function las_palmas.payment_attach(p_booking uuid, p_session text) returns void
language sql volatile security definer set search_path = '' as $$
  update las_palmas.bookings set payment_session = p_session where id = p_booking and status = 'held' and price_mxn is not null
$$;

create function las_palmas.payment_session(p_booking uuid) returns text
language sql stable security definer set search_path = '' as $$
  select payment_session from las_palmas.bookings where id = p_booking and status = 'held' and price_mxn is not null
$$;

-- The visitor left Stripe's page, or it closed: the court is free again.
create function las_palmas.payment_release(p_booking uuid) returns void
language sql volatile security definer set search_path = '' as $$
  update las_palmas.bookings set status = 'cancelled', cancelled_at = now(), hold_expires_at = null
   where id = p_booking and status = 'held' and price_mxn is not null
$$;

-- Called only after Stripe itself said the page was paid. Safe to call twice.
create function las_palmas.payment_done(p_booking uuid, p_session text, p_mxn numeric, p_intent text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  b las_palmas.bookings;
  result text;
begin
  select * into b from las_palmas.bookings where id = p_booking for update;
  if not found then return jsonb_build_object('result', 'refund'); end if;
  if b.paid_at is not null and b.payment_session = p_session then
    result := case when b.status = 'cancelled' then 'cancelled' else 'already' end;
  elsif b.status = 'held' and b.price_mxn = p_mxn then
    update las_palmas.bookings
       set status = 'confirmed', hold_expires_at = null, paid_at = now(), payment_session = p_session, payment_intent = p_intent
     where id = b.id;
    result := 'confirmed';
  else
    result := 'refund';
  end if;
  return jsonb_build_object('result', result, 'id', b.id, 'code', b.code, 'start', lower(b.during), 'end', upper(b.during),
    'name', b.contact_name, 'phone', b.contact_phone, 'mxn', b.price_mxn, 'created_at', b.created_at,
    'court', (select number from las_palmas.club_courts where id = b.club_court_id));
end $$;

revoke all on function
  las_palmas.payment_attach(uuid, text), las_palmas.payment_session(uuid),
  las_palmas.payment_release(uuid), las_palmas.payment_done(uuid, text, numeric, text)
from public, anon, authenticated;
grant execute on function
  las_palmas.payment_attach(uuid, text), las_palmas.payment_session(uuid),
  las_palmas.payment_release(uuid), las_palmas.payment_done(uuid, text, numeric, text)
to las_palmas_web;
