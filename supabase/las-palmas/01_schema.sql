-- Las Palmas Club de Pádel: court bookings, in one schema that can be moved.
--
-- Everything the website needs lives in `las_palmas`. Nothing here points at another schema
-- (no auth.users, no public tables), so it can sit inside another project and be exported
-- later: see README.md in this folder.
--
-- The schema is closed to anon and authenticated. The website only talks to the
-- `las-palmas-booking` edge function, which calls the functions below.

create extension if not exists btree_gist with schema extensions;

create schema las_palmas;
revoke all on schema las_palmas from public;

-- ---------- Tables ----------

create table las_palmas.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text
);

create table las_palmas.club_booking_settings (
  club_id uuid primary key references las_palmas.clubs(id) on delete cascade,
  timezone text not null default 'America/Tijuana',
  slot_minutes int not null default 90 check (slot_minutes between 30 and 240),
  slot_starts time[] not null check (cardinality(slot_starts) > 0),
  days_ahead int not null default 7 check (days_ahead between 1 and 60),
  hold_minutes int not null default 15 check (hold_minutes between 5 and 60),
  lead_minutes int not null default 20 check (lead_minutes between 0 and 240),
  staff_whatsapp text,                                    -- pending from the club
  ip_salt text not null default gen_random_uuid()::text   -- so hashed IPs can't be reversed
);

create table las_palmas.club_courts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references las_palmas.clubs(id) on delete cascade,
  number int not null check (number > 0),
  name text,
  singles boolean not null default false,
  active boolean not null default true,
  walk_order int,                                         -- nearest to the hallway first
  unique (club_id, number)
);

create table las_palmas.club_hours (
  club_id uuid not null references las_palmas.clubs(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),   -- 0 = Sunday
  opens time not null,
  closes time not null,
  primary key (club_id, weekday),
  check (closes > opens)
);

create table las_palmas.club_closures (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references las_palmas.clubs(id) on delete cascade,
  club_court_id uuid references las_palmas.club_courts(id) on delete cascade,  -- null = whole club
  during tstzrange not null,
  reason text,
  check (not isempty(during))
);
create index on las_palmas.club_closures (club_id);
create index on las_palmas.club_closures (club_court_id);

create table las_palmas.bookings (
  id uuid primary key default gen_random_uuid(),
  club_court_id uuid not null references las_palmas.club_courts(id) on delete cascade,
  during tstzrange not null,
  status text not null default 'held' check (status in ('held','confirmed','cancelled','played','no_show')),
  source text not null default 'web' check (source in ('web','playtomic','walk_in','tournament','membership')),
  contact_name text,
  contact_phone text,
  notes text,
  hold_expires_at timestamptz,
  idempotency_key text unique,
  code text unique,
  requester_ip_hash text,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  check (not isempty(during)),
  check ((status = 'cancelled') = (cancelled_at is not null)),
  check ((status = 'held') = (hold_expires_at is not null)),
  -- the guarantee: two live bookings can never overlap on one court
  constraint bookings_no_overlap exclude using gist (club_court_id with =, during with &&)
    where (status in ('held','confirmed','played'))
);
create index on las_palmas.bookings (lower(during));
create index on las_palmas.bookings (contact_phone) where status = 'held';
create index on las_palmas.bookings (requester_ip_hash, created_at) where requester_ip_hash is not null;

alter table las_palmas.clubs enable row level security;
alter table las_palmas.club_booking_settings enable row level security;
alter table las_palmas.club_courts enable row level security;
alter table las_palmas.club_hours enable row level security;
alter table las_palmas.club_closures enable row level security;
alter table las_palmas.bookings enable row level security;

-- ---------- Rules (same as migration 20261201000005) ----------

create function las_palmas.court_availability(p_from timestamptz, p_to timestamptz)
returns table (court_number int, starts_at timestamptz, ends_at timestamptz, status text)
language sql stable security definer set search_path = '' as $$
  select cc.number, lower(b.during), upper(b.during), b.status
    from las_palmas.bookings b
    join las_palmas.club_courts cc on cc.id = b.club_court_id
   where p_to > p_from and p_to - p_from <= interval '32 days'
     and b.during && tstzrange(p_from, p_to)
     and (b.status in ('confirmed','played') or (b.status = 'held' and b.hold_expires_at > now()))
  union all
  select cc.number, greatest(lower(x.during), p_from), least(upper(x.during), p_to), 'closed'
    from las_palmas.club_closures x
    join las_palmas.club_courts cc
      on cc.id = x.club_court_id or (x.club_court_id is null and cc.club_id = x.club_id)
   where p_to > p_from and p_to - p_from <= interval '32 days'
     and cc.active and x.during && tstzrange(p_from, p_to)
$$;

create function las_palmas.court_is_free(p_court uuid, t0 timestamptz, t1 timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
           select 1 from las_palmas.bookings b
            where b.club_court_id = p_court and b.during && tstzrange(t0, t1)
              and (b.status in ('confirmed','played') or (b.status = 'held' and b.hold_expires_at > now())))
     and not exists (
           select 1 from las_palmas.club_closures x
             join las_palmas.club_courts cc on cc.id = p_court
            where (x.club_court_id = p_court or (x.club_court_id is null and x.club_id = cc.club_id))
              and x.during && tstzrange(t0, t1))
$$;

create function las_palmas.next_free_slot(p_from timestamptz default now(), p_days int default null)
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
                 or (d + st + make_interval(mins => s.slot_minutes)) > (d + h.closes)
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

create function las_palmas.request_hold(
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

  if (select count(*) from las_palmas.bookings
       where contact_phone = phone and status = 'held' and hold_expires_at > now()) >= 2 then
    raise exception 'too many open holds for this phone' using errcode = 'P0429';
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
  values (cc.id, tstzrange(p_start, t1), 'held', 'web', nm, phone,
          now() + make_interval(mins => s.hold_minutes), p_idempotency_key,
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

create function las_palmas.expire_holds() returns int
language sql volatile security definer set search_path = '' as $$
  with x as (
    update las_palmas.bookings set status = 'cancelled', cancelled_at = now(), hold_expires_at = null
     where status = 'held' and hold_expires_at <= now()
    returning 1)
  select count(*)::int from x
$$;

create function las_palmas.opening_hours() returns table (weekday int, opens text, closes text)
language sql stable security definer set search_path = '' as $$
  select h.weekday, h.opens::text, h.closes::text from las_palmas.club_hours h order by h.weekday
$$;

create function las_palmas.hash_ip(p_ip text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to(s.ip_salt || p_ip, 'UTF8')), 'hex') from las_palmas.club_booking_settings s limit 1
$$;

-- ---------- Moving it to another project ----------
-- export_json() returns every row; import_json() loads them into an empty copy of this schema.

create function las_palmas.export_json() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'clubs',                 (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from las_palmas.clubs x),
    'club_booking_settings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from las_palmas.club_booking_settings x),
    'club_courts',           (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from las_palmas.club_courts x),
    'club_hours',            (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from las_palmas.club_hours x),
    'club_closures',         (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from las_palmas.club_closures x),
    'bookings',              (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from las_palmas.bookings x))
$$;

create function las_palmas.import_json(d jsonb) returns void
language plpgsql volatile set search_path = '' as $$
begin
  if exists (select 1 from las_palmas.clubs) then
    raise exception 'las_palmas already has data: import only into an empty copy';
  end if;
  insert into las_palmas.clubs                 select * from jsonb_populate_recordset(null::las_palmas.clubs, d->'clubs');
  insert into las_palmas.club_booking_settings select * from jsonb_populate_recordset(null::las_palmas.club_booking_settings, d->'club_booking_settings');
  insert into las_palmas.club_courts           select * from jsonb_populate_recordset(null::las_palmas.club_courts, d->'club_courts');
  insert into las_palmas.club_hours            select * from jsonb_populate_recordset(null::las_palmas.club_hours, d->'club_hours');
  insert into las_palmas.club_closures         select * from jsonb_populate_recordset(null::las_palmas.club_closures, d->'club_closures');
  insert into las_palmas.bookings              select * from jsonb_populate_recordset(null::las_palmas.bookings, d->'bookings');
end $$;

revoke all on all tables in schema las_palmas from public, anon, authenticated;
revoke all on all functions in schema las_palmas from public, anon, authenticated;

-- The website's function works as this role: it can call five functions and nothing else.
create role las_palmas_web nologin noinherit;
grant las_palmas_web to postgres;
grant usage on schema las_palmas to las_palmas_web;
grant execute on function
  las_palmas.opening_hours(),
  las_palmas.hash_ip(text),
  las_palmas.court_availability(timestamptz, timestamptz),
  las_palmas.next_free_slot(timestamptz, int),
  las_palmas.request_hold(int, timestamptz, text, text, text, text)
to las_palmas_web;

-- Lapsed holds are cleared every minute. The job name belongs to this schema alone.
create extension if not exists pg_cron;
select cron.schedule('las-palmas-expire-holds', '* * * * *', 'select las_palmas.expire_holds()');
