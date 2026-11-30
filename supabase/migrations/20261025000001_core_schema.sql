-- Padel tournament platform — core schema.
-- Design rules:
--   * Matches never assume permanent teams: who played is in match_participants (dynamic partnerships).
--   * A participant can be on court at most once per round (DB-enforced).
--   * Results are append-only revisions; exactly one confirmed revision per match.
--   * Every important change writes to audit_log, which cannot be updated or deleted.

create extension if not exists pgcrypto;

-- ---------- Users / players ----------

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) > 0),
  created_at timestamptz not null default now()
);

create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  name text not null,
  city text
);

-- Reusable player profiles, owned by an organizer (or linked to a user account).
create table public.players (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  user_id uuid references auth.users(id),
  display_name text not null check (length(trim(display_name)) > 0),
  avatar_url text,
  skill_level numeric(3,1) check (skill_level between 0 and 10),
  club_id uuid references clubs(id),
  category text, -- e.g. 'M' | 'F' | other organizer-defined category
  active boolean not null default true,
  created_at timestamptz not null default now()
);
-- Duplicate prevention: same organizer can't create two active players with the same normalized name.
create unique index players_owner_name_uniq on players (owner_id, lower(trim(display_name))) where active;

-- Contact info lives in its own table so public policies can never expose it.
create table public.player_contacts (
  player_id uuid primary key references players(id) on delete cascade,
  email text,
  phone text
);
create unique index player_contacts_email_uniq on player_contacts (lower(email)) where email is not null;

-- ---------- Tournaments ----------

create table public.tournament_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  name text not null,
  format text not null,
  config jsonb not null,
  created_at timestamptz not null default now()
);

create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  slug text not null unique default encode(gen_random_bytes(6), 'hex'),
  name text not null,
  description text,
  format text not null check (format in ('americano','mexicano','fixed_team','round_robin','mixed_americano','team_americano','king_of_court')),
  status text not null default 'draft'
    check (status in ('draft','registration','in_progress','knockout','completed','cancelled')),
  visibility text not null default 'private' check (visibility in ('private','invite_only','public')),
  registration_status text not null default 'closed' check (registration_status in ('open','closed','waitlist')),
  starts_at timestamptz,
  venue text,
  min_participants int check (min_participants >= 2),
  max_participants int check (max_participants >= min_participants),
  -- Full rules (scoring, ranking, rotation, substitution, qualification). Validated by the engine (Zod) before write.
  config jsonb not null,
  config_version int not null default 1,
  template_id uuid references tournament_templates(id),
  created_at timestamptz not null default now()
);

-- Every config change is versioned so historical rankings can be re-explained with the rules in force at the time.
create table public.tournament_config_versions (
  tournament_id uuid not null references tournaments(id) on delete cascade,
  version int not null,
  config jsonb not null,
  changed_by uuid not null references auth.users(id),
  changed_at timestamptz not null default now(),
  primary key (tournament_id, version)
);

create table public.tournament_staff (
  tournament_id uuid not null references tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  role text not null check (role in ('owner','admin','assistant')),
  primary key (tournament_id, user_id)
);

create table public.courts (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  number int not null check (number > 0),
  name text,
  active boolean not null default true,
  unique (tournament_id, number),
  unique (id, tournament_id)
);

create table public.tournament_participants (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  player_id uuid not null references players(id),
  status text not null default 'registered'
    check (status in ('invited','registered','waitlisted','checked_in','withdrawn','substitute','removed')),
  waitlist_position int,
  seed int,
  registered_at timestamptz not null default now(),
  unique (tournament_id, player_id),            -- no duplicate registrations
  unique (id, tournament_id),
  check ((status = 'waitlisted') = (waitlist_position is not null))
);
create unique index participants_waitlist_pos on tournament_participants (tournament_id, waitlist_position) where waitlist_position is not null;

-- Fixed teams (only for team formats). Composite FKs guarantee members belong to the same tournament.
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  name text,
  seed int,
  group_label text,
  status text not null default 'active' check (status in ('active','withdrawn','eliminated')),
  unique (id, tournament_id)
);

create table public.team_members (
  tournament_id uuid not null,
  team_id uuid not null,
  participant_id uuid not null,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  foreign key (team_id, tournament_id) references teams(id, tournament_id) on delete cascade,
  foreign key (participant_id, tournament_id) references tournament_participants(id, tournament_id),
  primary key (team_id, participant_id)
);
-- A participant can be an active member of only one team per tournament.
create unique index team_members_one_team on team_members (tournament_id, participant_id) where left_at is null;

-- ---------- Stages, rounds, matches ----------

create table public.stages (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  kind text not null check (kind in ('qualifying','group','knockout','consolation','placement')),
  position int not null,
  name text not null,
  config jsonb not null default '{}',
  unique (tournament_id, position),
  unique (id, tournament_id)
);

create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null,
  stage_id uuid not null,
  number int not null check (number > 0),
  status text not null default 'draft' check (status in ('draft','published','in_progress','completed')),
  generator_seed text,      -- reproducible generation
  generator_version text,   -- engine version used
  starts_at timestamptz,
  foreign key (stage_id, tournament_id) references stages(id, tournament_id) on delete cascade,
  unique (stage_id, number),
  unique (id, tournament_id)
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null,
  round_id uuid not null,
  court_id uuid,
  bracket_code text, -- e.g. 'R1-M1', 'F', '3P' for knockout stages
  status text not null default 'scheduled'
    check (status in ('scheduled','ready','in_progress','completed','disputed','delayed','abandoned','cancelled')),
  scheduled_at timestamptz,
  version int not null default 1, -- optimistic concurrency for score updates
  foreign key (round_id, tournament_id) references rounds(id, tournament_id) on delete cascade,
  foreign key (court_id, tournament_id) references courts(id, tournament_id),
  unique (id, round_id),
  unique (id, tournament_id)
);
-- One match per court per round.
create unique index matches_court_per_round on matches (round_id, court_id) where court_id is not null and status <> 'cancelled';

create table public.match_sides (
  match_id uuid not null references matches(id) on delete cascade,
  side char(1) not null check (side in ('A','B')),
  team_id uuid references teams(id), -- set only in fixed-team formats
  primary key (match_id, side)
);

-- Dynamic partnerships: who actually played, on which side, and who gets the credit.
create table public.match_participants (
  match_id uuid not null,
  round_id uuid not null,
  tournament_id uuid not null,
  side char(1) not null check (side in ('A','B')),
  participant_id uuid not null,
  credited_participant_id uuid not null, -- differs from participant_id for temporary subs crediting the original
  foreign key (match_id, round_id) references matches(id, round_id) on delete cascade,
  foreign key (match_id, tournament_id) references matches(id, tournament_id) on delete cascade,
  foreign key (participant_id, tournament_id) references tournament_participants(id, tournament_id),
  foreign key (credited_participant_id, tournament_id) references tournament_participants(id, tournament_id),
  foreign key (match_id, side) references match_sides(match_id, side) on delete cascade,
  primary key (match_id, participant_id),
  unique (round_id, participant_id) -- never double-booked within a round
);

-- Bracket wiring: where each side of a knockout match comes from.
create table public.bracket_links (
  match_id uuid not null references matches(id) on delete cascade,
  side char(1) not null check (side in ('A','B')),
  source_match_id uuid not null references matches(id) on delete cascade,
  take text not null check (take in ('winner','loser')),
  primary key (match_id, side),
  check (match_id <> source_match_id)
);

-- Result revisions. Never updated in place except for status transitions to superseded/voided.
create table public.match_results (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references matches(id) on delete cascade,
  revision int not null,
  score jsonb not null,       -- {a, b, sets?: [{a,b}]}, validated by the engine
  outcome text not null default 'normal' check (outcome in ('normal','walkover','abandoned')),
  walkover_winner char(1) check (walkover_winner in ('A','B')),
  status text not null check (status in ('submitted','confirmed','superseded','voided','disputed')),
  reason text,                -- required for corrections
  idempotency_key text not null unique,
  submitted_by uuid not null references auth.users(id),
  confirmed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (match_id, revision),
  check ((outcome = 'walkover') = (walkover_winner is not null))
);
create unique index match_results_one_confirmed on match_results (match_id) where status = 'confirmed';

-- Ranking snapshots: the rows plus the exact config used, so a ranking can always be explained later.
create table public.standings_snapshots (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  stage_id uuid references stages(id) on delete cascade,
  config_version int not null,
  engine_version text not null,
  rows jsonb not null,
  caused_by_result uuid references match_results(id),
  computed_at timestamptz not null default now()
);

-- ---------- Substitutions, invitations, audit ----------

create table public.substitutions (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  out_participant_id uuid not null,
  in_participant_id uuid not null,
  method text not null check (method in ('automatic_ranking','automatic_waitlist','manual','temporary')),
  credit_policy text not null check (credit_policy in ('keep_with_original','transfer_to_substitute','credit_original')),
  team_id uuid references teams(id),
  from_round int not null check (from_round > 0),
  to_round int check (to_round >= from_round),
  reason text not null check (length(trim(reason)) > 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (out_participant_id, tournament_id) references tournament_participants(id, tournament_id),
  foreign key (in_participant_id, tournament_id) references tournament_participants(id, tournament_id),
  check (out_participant_id <> in_participant_id),
  check (method <> 'temporary' or to_round is not null)
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  token_hash text not null unique, -- store only a hash of the link token
  email text,
  max_uses int not null default 1 check (max_uses > 0),
  uses int not null default 0 check (uses <= max_uses),
  expires_at timestamptz not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  tournament_id uuid references tournaments(id) on delete set null,
  actor uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  reason text,
  at timestamptz not null default now()
);

create function public.audit_log_immutable() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is append-only';
end $$;
create trigger audit_log_no_update before update or delete on audit_log
  for each row execute function audit_log_immutable();

-- ---------- Permission helpers ----------

create function public.staff_role(t uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from tournaments where id = t and owner_id = auth.uid()) then 'owner'
              else (select role from tournament_staff where tournament_id = t and user_id = auth.uid()) end
$$;

create function public.is_staff(t uuid) returns boolean
language sql stable security definer set search_path = public as $$ select staff_role(t) is not null $$;

create function public.is_admin(t uuid) returns boolean
language sql stable security definer set search_path = public as $$ select staff_role(t) in ('owner','admin') $$;

create function public.is_public(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tournaments where id = t and visibility = 'public')
$$;

-- ---------- Result confirmation (transactional, idempotent, concurrency-safe) ----------
-- Score *validation* against the format rules is done by the engine in the submit-result edge function,
-- which then calls this RPC. This function enforces the structural invariants and permissions itself,
-- so a direct client call can never bypass them.

create function public.confirm_match_result(
  p_match_id uuid,
  p_score jsonb,
  p_outcome text,
  p_walkover_winner char(1),
  p_idempotency_key text,
  p_expected_version int,
  p_reason text default null
) returns match_results
language plpgsql security definer set search_path = public as $$
declare
  m matches;
  existing match_results;
  prev match_results;
  new_row match_results;
  next_rev int;
begin
  -- Idempotency: the same request replayed returns the original row, no second write.
  select * into existing from match_results where idempotency_key = p_idempotency_key;
  if found then
    if existing.match_id <> p_match_id then raise exception 'idempotency key reused for another match'; end if;
    return existing;
  end if;

  select * into m from matches where id = p_match_id for update; -- serialize concurrent submissions
  if not found then raise exception 'match not found'; end if;
  if not is_staff(m.tournament_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if m.status in ('cancelled') then raise exception 'match is cancelled'; end if;
  if m.version <> p_expected_version then
    raise exception 'match was updated by someone else (expected version %, current %)', p_expected_version, m.version
      using errcode = '40001';
  end if;
  if (p_score->>'a') is null or (p_score->>'b') is null
     or (p_score->>'a')::int < 0 or (p_score->>'b')::int < 0 then
    raise exception 'invalid score payload';
  end if;
  if (select count(*) from match_participants where match_id = p_match_id) = 0 then
    raise exception 'match has no participants';
  end if;

  select * into prev from match_results where match_id = p_match_id and status = 'confirmed';
  if found then
    if p_reason is null or length(trim(p_reason)) = 0 then
      raise exception 'a reason is required to correct a confirmed result';
    end if;
    if not is_admin(m.tournament_id) then
      raise exception 'only owners/admins can correct confirmed results' using errcode = '42501';
    end if;
    -- Knockout safety: refuse if a dependent match already has a confirmed result.
    if exists (
      select 1 from bracket_links bl join match_results r on r.match_id = bl.match_id and r.status = 'confirmed'
      where bl.source_match_id = p_match_id
    ) then
      raise exception 'a later bracket match already has a result; void it first';
    end if;
    update match_results set status = 'superseded' where id = prev.id;
  end if;

  select coalesce(max(revision), 0) + 1 into next_rev from match_results where match_id = p_match_id;
  insert into match_results (match_id, revision, score, outcome, walkover_winner, status, reason,
                             idempotency_key, submitted_by, confirmed_by)
  values (p_match_id, next_rev, p_score, coalesce(p_outcome, 'normal'), p_walkover_winner, 'confirmed', p_reason,
          p_idempotency_key, auth.uid(), auth.uid())
  returning * into new_row;

  update matches set status = 'completed', version = version + 1 where id = p_match_id;

  insert into audit_log (tournament_id, actor, action, entity, entity_id, before, after, reason)
  values (m.tournament_id, auth.uid(), case when prev.id is null then 'result.confirm' else 'result.correct' end,
          'match', p_match_id, to_jsonb(prev), to_jsonb(new_row), p_reason);
  return new_row;
end $$;

-- ---------- Row Level Security ----------

alter table profiles enable row level security;
alter table clubs enable row level security;
alter table players enable row level security;
alter table player_contacts enable row level security;
alter table tournament_templates enable row level security;
alter table tournaments enable row level security;
alter table tournament_config_versions enable row level security;
alter table tournament_staff enable row level security;
alter table courts enable row level security;
alter table tournament_participants enable row level security;
alter table teams enable row level security;
alter table team_members enable row level security;
alter table stages enable row level security;
alter table rounds enable row level security;
alter table matches enable row level security;
alter table match_sides enable row level security;
alter table match_participants enable row level security;
alter table bracket_links enable row level security;
alter table match_results enable row level security;
alter table standings_snapshots enable row level security;
alter table substitutions enable row level security;
alter table invitations enable row level security;
alter table audit_log enable row level security;

create policy own_profile on profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy own_clubs on clubs for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy own_templates on tournament_templates for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Players: organizers manage their own; staff of a tournament can read players in it.
create policy players_owner on players for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy players_staff_read on players for select using (
  exists (select 1 from tournament_participants tp where tp.player_id = players.id and is_staff(tp.tournament_id)));
-- Contacts: owner only. No public or staff-wide access.
create policy contacts_owner on player_contacts for all
  using (exists (select 1 from players p where p.id = player_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from players p where p.id = player_id and p.owner_id = auth.uid()));

create policy t_read on tournaments for select using (visibility = 'public' or is_staff(id));
create policy t_insert on tournaments for insert with check (owner_id = auth.uid());
create policy t_update on tournaments for update using (is_admin(id)) with check (is_admin(id));
create policy t_delete on tournaments for delete using (owner_id = auth.uid());

create policy cfgv_read on tournament_config_versions for select using (is_staff(tournament_id));
create policy staff_read on tournament_staff for select using (is_staff(tournament_id));
create policy staff_write on tournament_staff for all using (is_admin(tournament_id)) with check (is_admin(tournament_id));

-- Generic pattern for tournament-scoped tables: public read for public tournaments, staff write.
do $$
declare t text;
begin
  foreach t in array array['courts','tournament_participants','teams','team_members','stages','rounds','matches',
                           'match_participants','standings_snapshots','substitutions']
  loop
    execute format('create policy %1$s_read on %1$I for select using (is_public(tournament_id) or is_staff(tournament_id))', t);
    execute format('create policy %1$s_write on %1$I for all using (is_staff(tournament_id)) with check (is_staff(tournament_id))', t);
  end loop;
end $$;

create policy sides_read on match_sides for select using (
  exists (select 1 from matches m where m.id = match_id and (is_public(m.tournament_id) or is_staff(m.tournament_id))));
create policy sides_write on match_sides for all
  using (exists (select 1 from matches m where m.id = match_id and is_staff(m.tournament_id)))
  with check (exists (select 1 from matches m where m.id = match_id and is_staff(m.tournament_id)));
create policy links_read on bracket_links for select using (
  exists (select 1 from matches m where m.id = match_id and (is_public(m.tournament_id) or is_staff(m.tournament_id))));
create policy links_write on bracket_links for all
  using (exists (select 1 from matches m where m.id = match_id and is_staff(m.tournament_id)))
  with check (exists (select 1 from matches m where m.id = match_id and is_staff(m.tournament_id)));

-- Results: readable publicly when confirmed; written ONLY through confirm_match_result (no insert/update policy).
create policy results_read on match_results for select using (
  exists (select 1 from matches m where m.id = match_id and
          (is_staff(m.tournament_id) or (is_public(m.tournament_id) and status = 'confirmed'))));

create policy invites_staff on invitations for all using (is_admin(tournament_id)) with check (is_admin(tournament_id));
create policy audit_read on audit_log for select using (is_admin(tournament_id));
-- No insert policy on audit_log: only security-definer functions write it.

-- Public-safe view of players: name/avatar/club only, for public tournaments. Never contact info.
create view public.public_tournament_players with (security_barrier) as
  select tp.tournament_id, tp.id as participant_id, p.display_name, p.avatar_url, c.name as club
  from tournament_participants tp
  join players p on p.id = tp.player_id
  left join clubs c on c.id = p.club_id
  join tournaments t on t.id = tp.tournament_id
  where t.visibility = 'public' and tp.status not in ('removed','invited');

grant execute on function confirm_match_result(uuid, jsonb, text, char, text, int, text) to authenticated;
revoke execute on function confirm_match_result(uuid, jsonb, text, char, text, int, text) from anon, public;
