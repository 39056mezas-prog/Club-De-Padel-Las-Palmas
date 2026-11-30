-- Website v2: anonymous holds, the next free slot, events and the shop catalog.
--
-- The booking panel only asks for a name and a WhatsApp number, so visitors are anonymous.
-- They never write tables: the `booking-hold` edge function calls request_hold() with the
-- service role, and request_hold() enforces every rule the site depends on:
--   * the slot is on the club's grid, inside opening hours, not closed, in the booking window
--   * at most 2 live holds per phone, 6 requests per IP hash per hour
--   * idempotent: the same key returns the same booking
--   * overlaps are still impossible: the GiST exclusion constraint from 0004 has the last word
-- Holds lapse after hold_minutes. Reads treat a lapsed hold as free immediately; a pg_cron job
-- (where available) cancels them so they stop blocking the exclusion constraint.

-- ---------- Booking settings and staff ----------

create table public.club_booking_settings (
  club_id uuid primary key references public.clubs(id) on delete cascade,
  timezone text not null default 'America/Tijuana',
  slot_minutes int not null default 90 check (slot_minutes between 30 and 240),
  slot_starts time[] not null check (cardinality(slot_starts) > 0),
  days_ahead int not null default 7 check (days_ahead between 1 and 60),
  hold_minutes int not null default 15 check (hold_minutes between 5 and 60),
  lead_minutes int not null default 20 check (lead_minutes between 0 and 240),
  staff_whatsapp text
);

create table public.club_staff (
  club_id uuid not null references public.clubs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'staff' check (role in ('staff','manager')),
  primary key (club_id, user_id)
);

create function public.is_club_staff(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.clubs where id = c and owner_id = auth.uid())
      or exists (select 1 from public.club_staff where club_id = c and user_id = auth.uid())
$$;

alter table public.club_booking_settings enable row level security;
alter table public.club_staff enable row level security;
create policy settings_read on public.club_booking_settings for select using (true);
create policy settings_staff on public.club_booking_settings for update
  using (public.is_club_staff(club_id)) with check (public.is_club_staff(club_id));
create policy staff_read on public.club_staff for select using (public.is_club_staff(club_id));
create policy staff_owner_manage on public.club_staff for all
  using (exists (select 1 from public.clubs c where c.id = club_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.clubs c where c.id = club_id and c.owner_id = auth.uid()));

-- "Nearest" = walking order from the hallway; the club sets it.
alter table public.club_courts add column walk_order int;

-- Holds carry a short code the visitor quotes on WhatsApp, and a hashed requester IP for rate limits.
alter table public.bookings
  add column code text unique,
  add column requester_ip_hash text;
create index bookings_phone_live on public.bookings (contact_phone) where status = 'held';
create index bookings_ip_recent on public.bookings (requester_ip_hash, created_at) where requester_ip_hash is not null;

-- Staff see and manage every booking at their club (confirm a hold, cancel, mark played).
create policy bookings_read_staff on public.bookings for select
  using (public.is_club_staff((select cc.club_id from public.club_courts cc where cc.id = club_court_id)));
create policy bookings_update_staff on public.bookings for update
  using (public.is_club_staff((select cc.club_id from public.club_courts cc where cc.id = club_court_id)))
  with check (public.is_club_staff((select cc.club_id from public.club_courts cc where cc.id = club_court_id)));
create policy club_courts_staff on public.club_courts for all
  using (public.is_club_staff(club_id)) with check (public.is_club_staff(club_id));
create policy club_hours_staff on public.club_hours for all
  using (public.is_club_staff(club_id)) with check (public.is_club_staff(club_id));
create policy club_closures_staff on public.club_closures for all
  using (public.is_club_staff(club_id)) with check (public.is_club_staff(club_id));

-- ---------- Availability ----------
-- The 0004 view ran as its owner (security_invoker = false) and exposed every booking range
-- to anyone. It is replaced by a function that answers one window at a time, returns only
-- court number + time + status, treats lapsed holds as free and closures as taken.

revoke all on public.court_availability from anon, authenticated;
drop view public.court_availability;

create function public.court_availability(p_from timestamptz, p_to timestamptz)
returns table (court_number int, starts_at timestamptz, ends_at timestamptz, status text)
language sql stable security definer set search_path = '' as $$
  select cc.number, lower(b.during), upper(b.during), b.status
    from public.bookings b
    join public.club_courts cc on cc.id = b.club_court_id
   where p_to > p_from and p_to - p_from <= interval '32 days'
     and b.during && tstzrange(p_from, p_to)
     and (b.status in ('confirmed','played') or (b.status = 'held' and b.hold_expires_at > now()))
  union all
  select cc.number, greatest(lower(x.during), p_from), least(upper(x.during), p_to), 'closed'
    from public.club_closures x
    join public.club_courts cc
      on cc.id = x.club_court_id or (x.club_court_id is null and cc.club_id = x.club_id)
   where p_to > p_from and p_to - p_from <= interval '32 days'
     and cc.active and x.during && tstzrange(p_from, p_to)
$$;
grant execute on function public.court_availability(timestamptz, timestamptz) to anon, authenticated;

-- Is a court free for [t0, t1)? Lapsed holds don't count; closures do.
create function public.court_is_free(p_court uuid, t0 timestamptz, t1 timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
           select 1 from public.bookings b
            where b.club_court_id = p_court and b.during && tstzrange(t0, t1)
              and (b.status in ('confirmed','played') or (b.status = 'held' and b.hold_expires_at > now())))
     and not exists (
           select 1 from public.club_closures x
             join public.club_courts cc on cc.id = p_court
            where (x.club_court_id = p_court or (x.club_court_id is null and x.club_id = cc.club_id))
              and x.during && tstzrange(t0, t1))
$$;
revoke all on function public.court_is_free(uuid, timestamptz, timestamptz) from public, anon, authenticated;

-- ---------- Next free slot ----------
-- Earliest slot on the grid (after now + lead time) with any free court, and every court free
-- then: doubles before the singles court, nearest (walk_order) first. Feeds "Tu cancha", the
-- ‹ › selector and the Eventos quick-booking module.

create function public.next_free_slot(p_from timestamptz default now(), p_days int default null)
returns table (slot_start timestamptz, slot_end timestamptz, court_numbers int[])
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.club_booking_settings;
  h public.club_hours;
  d date;
  st time;
  t0 timestamptz;
  t1 timestamptz;
  free int[];
  first_day date;
begin
  select * into s from public.club_booking_settings limit 1;
  if not found then return; end if;
  first_day := (greatest(p_from, now()) at time zone s.timezone)::date;
  for i in 0 .. least(coalesce(p_days, s.days_ahead), s.days_ahead) - 1 loop
    d := first_day + i;
    select * into h from public.club_hours where club_id = s.club_id and weekday = extract(dow from d)::int;
    continue when not found;
    foreach st in array (select array_agg(x order by x) from unnest(s.slot_starts) x) loop
      t0 := (d + st) at time zone s.timezone;
      t1 := t0 + make_interval(mins => s.slot_minutes);
      continue when st < h.opens
                 or (d + st + make_interval(mins => s.slot_minutes)) > (d + h.closes)
                 or t0 < greatest(p_from, now()) + make_interval(mins => s.lead_minutes);
      select array_agg(cc.number order by cc.singles, coalesce(cc.walk_order, cc.number))
        into free
        from public.club_courts cc
       where cc.club_id = s.club_id and cc.active and public.court_is_free(cc.id, t0, t1);
      if free is not null then
        slot_start := t0; slot_end := t1; court_numbers := free;
        return next;
        return;
      end if;
    end loop;
  end loop;
end $$;
grant execute on function public.next_free_slot(timestamptz, int) to anon, authenticated;

-- ---------- Holds ----------

create function public.request_hold(
  p_court_number int, p_start timestamptz, p_name text, p_phone text,
  p_idempotency_key text, p_ip_hash text default null
) returns public.bookings
language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.club_booking_settings;
  cc public.club_courts;
  h public.club_hours;
  r public.bookings;
  local_start timestamp;
  t1 timestamptz;
  phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  nm text := btrim(coalesce(p_name, ''));
begin
  if p_idempotency_key is null or length(p_idempotency_key) not between 8 and 80 then
    raise exception 'invalid idempotency key' using errcode = '22023';
  end if;
  select * into r from public.bookings where idempotency_key = p_idempotency_key;
  if found then return r; end if;

  select * into s from public.club_booking_settings limit 1;
  if not found then raise exception 'booking is not configured' using errcode = '55000'; end if;
  if length(nm) not between 2 and 80 then raise exception 'invalid name' using errcode = '22023'; end if;
  if length(phone) not between 10 and 13 then raise exception 'invalid phone' using errcode = '22023'; end if;

  select * into cc from public.club_courts where club_id = s.club_id and number = p_court_number and active;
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
  select * into h from public.club_hours where club_id = s.club_id and weekday = extract(dow from local_start)::int;
  if not found or local_start::time < h.opens
     or local_start + make_interval(mins => s.slot_minutes) > local_start::date + h.closes then
    raise exception 'club is closed then' using errcode = '22023';
  end if;
  if exists (select 1 from public.club_closures x
              where (x.club_court_id = cc.id or (x.club_court_id is null and x.club_id = cc.club_id))
                and x.during && tstzrange(p_start, t1)) then
    raise exception 'slot taken' using errcode = '23P01';
  end if;

  if (select count(*) from public.bookings
       where contact_phone = phone and status = 'held' and hold_expires_at > now()) >= 2 then
    raise exception 'too many open holds for this phone' using errcode = 'P0429';
  end if;
  if p_ip_hash is not null and (select count(*) from public.bookings
       where requester_ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 6 then
    raise exception 'too many requests' using errcode = 'P0429';
  end if;

  -- lapsed holds on this court must not block the exclusion constraint
  update public.bookings
     set status = 'cancelled', cancelled_at = now(), hold_expires_at = null
   where club_court_id = cc.id and status = 'held' and hold_expires_at <= now();

  insert into public.bookings (club_court_id, during, status, source, contact_name, contact_phone,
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
    select * into r from public.bookings where idempotency_key = p_idempotency_key;
    if found then return r; end if;
    raise;
end $$;
revoke all on function public.request_hold(int, timestamptz, text, text, text, text) from public, anon, authenticated;

create function public.expire_holds() returns int
language sql volatile security definer set search_path = '' as $$
  with x as (
    update public.bookings set status = 'cancelled', cancelled_at = now(), hold_expires_at = null
     where status = 'held' and hold_expires_at <= now()
    returning 1)
  select count(*)::int from x
$$;
revoke all on function public.expire_holds() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.request_hold(int, timestamptz, text, text, text, text) to service_role';
    execute 'grant execute on function public.expire_holds() to service_role';
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('lp-expire-holds', '* * * * *', 'select public.expire_holds()');
  end if;
end $$;

-- ---------- Events ----------

create table public.events (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  type text not null check (type in ('liga','americano','torneo','clinica','social')),
  title text not null check (length(btrim(title)) > 0),
  subtitle text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  spots int check (spots > 0),
  spots_left int check (spots_left >= 0),
  price text,
  level text not null default 'todos' check (level in ('todos','principiante','intermedio','avanzado')),
  poster text,
  status text not null default 'abierto' check (status in ('en_curso','abierto','lleno','proximo','cancelado')),
  featured boolean not null default false,
  action text not null default 'detalles' check (action in ('encuentros','inscribirme','detalles')),
  tournament_id uuid references public.tournaments(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at),
  check (spots_left is null or spots is null or spots_left <= spots)
);
create index events_upcoming on public.events (starts_at);
alter table public.events enable row level security;
create policy events_read on public.events for select using (status <> 'cancelado');
create policy events_staff on public.events for all
  using (public.is_club_staff(club_id)) with check (public.is_club_staff(club_id));

-- ---------- Shop catalog (browse online, buy in person: no orders, no payments) ----------

create table public.products (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  category text not null check (category in ('playeras','sudaderas','gorras','accesorios')),
  kind_es text not null,
  kind_en text not null,
  price_cents int check (price_cents >= 0),
  sizes text[] not null default '{}',
  colors jsonb not null default '[]' check (jsonb_typeof(colors) = 'array'),
  photo text,
  in_store boolean not null default true,
  active boolean not null default true,
  sort int not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.products enable row level security;
create policy products_read on public.products for select using (active);
create policy products_staff on public.products for all
  using (public.is_club_staff(club_id)) with check (public.is_club_staff(club_id));

-- ---------- One-time setup for Las Palmas ----------
-- select public.seed_las_palmas('<owner auth.users id>');  -- run once, as postgres
create function public.seed_las_palmas(p_owner uuid) returns uuid
language plpgsql volatile set search_path = '' as $$
declare club uuid;
begin
  insert into public.clubs (owner_id, name, city) values (p_owner, 'Las Palmas Club de Pádel', 'Ensenada')
  returning id into club;
  insert into public.club_courts (club_id, number, name, surface, singles, walk_order) values
    (club, 1, 'Chevrolet', 'glass', false, 1), (club, 2, null, 'glass', false, 2),
    (club, 3, null, 'clay', false, 3),         (club, 4, null, 'clay', false, 5),
    (club, 5, null, 'clay', false, 6),         (club, 6, null, 'clay', false, 7),
    (club, 7, null, 'glass', false, 4),        (club, 8, null, 'glass', false, 8),
    (club, 9, '1v1', 'glass', true, 9);
  -- TODO(club): confirm hours and slot grid
  insert into public.club_hours (club_id, weekday, opens, closes)
  select club, wd, case when wd in (0, 6) then '08:00'::time else '06:00'::time end,
                   case when wd in (0, 6) then '22:00'::time else '23:00'::time end
    from generate_series(0, 6) wd;
  insert into public.club_booking_settings (club_id, slot_starts)
  values (club, array['07:00','08:30','10:00','11:30','13:00','14:30','16:00','17:30','19:00','20:30']::time[]);
  insert into public.products (club_id, name, category, kind_es, kind_en, sizes, colors, photo, sort) values
    (club, 'Crewneck Padel Club', 'sudaderas', 'Sudadera', 'Sweatshirt', '{S,M,L,XL}', '[{"es":"crema","en":"cream"}]', '/shop/crewneck-padel-club.webp', 1),
    (club, 'Crew Padel Palmas', 'sudaderas', 'Sudadera', 'Sweatshirt', '{S,M,L,XL}', '[{"es":"negra","en":"black"}]', '/shop/crew-padel-palmas.webp', 2),
    (club, 'Playera Palmas Club', 'playeras', 'Playera', 'T-shirt', '{S,M,L,XL}', '[{"es":"blanca","en":"white"}]', '/shop/playera-palmas-club.webp', 3),
    (club, 'Manga larga Padel Palmas Crew', 'playeras', 'Manga larga', 'Long sleeve', '{S,M,L,XL}', '[{"es":"negra","en":"black"}]', '/shop/manga-larga-crew.webp', 4),
    (club, 'Playera Padel Palmas Crew', 'playeras', 'Playera', 'T-shirt', '{S,M,L,XL}', '[{"es":"negra con dorado","en":"black with gold"}]', '/shop/playera-crew-dorado.webp', 5),
    (club, 'Gorras P', 'gorras', 'Gorra', 'Cap', '{}', '[{"es":"negro","en":"black"},{"es":"crema","en":"cream"},{"es":"verde","en":"green"},{"es":"arena","en":"sand"}]', '/shop/gorras-p.webp', 6),
    (club, 'Paletero Siux Hiro Star', 'accesorios', 'Paletero', 'Racket bag', '{}', '[{"es":"negro y azul","en":"black and blue"}]', '/shop/paletero.webp', 7),
    (club, 'Mochila de pádel', 'accesorios', 'Mochila', 'Backpack', '{}', '[{"es":"negra","en":"black"}]', '/shop/mochila.webp', 8);
  return club;
end $$;
revoke all on function public.seed_las_palmas(uuid) from public, anon, authenticated;

-- ---------- Live league page ----------
-- /torneos refreshes when results or standings change (Supabase Realtime; RLS still applies).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.standings_snapshots, public.matches;
  end if;
end $$;
