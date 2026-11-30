-- Migration 2: move all official tournament writes behind the trusted backend.
--
-- Findings from the Phase A review that this fixes:
--   1. Staff clients could INSERT/UPDATE/DELETE matches, match_participants, rounds, standings_snapshots and
--      substitutions directly through the API, bypassing engine validation and the audit log.
--   2. confirm_match_result() was executable by any signed-in staff member and accepted any non-negative
--      score: format rules (24-point totals, valid sets, no knockout draws) were not enforced server-side.
--   3. tournaments.config could be changed directly with no version history, so old rankings could not be
--      explained after a rule change.
--   4. Rests were not stored, so rest compensation could not be computed (and unavailability was
--      indistinguishable from resting).
--
-- After this migration, the only writer of official state is the backend service (edge functions, which
-- connect with the database URL and run src/server inside one transaction per operation).

-- ---------- 1. Clients can read official state, never write it ----------
do $$
declare t text;
begin
  foreach t in array array['stages','rounds','matches','match_participants','standings_snapshots','substitutions']
  loop
    execute format('drop policy if exists %1$s_write on %1$I', t);
  end loop;
end $$;
drop policy if exists sides_write on match_sides;
drop policy if exists links_write on bracket_links;
-- Registration data (courts, participants, teams) stays editable by staff through the API.

-- ---------- 2. Replace the direct-call RPC with the backend service ----------
drop function if exists public.confirm_match_result(uuid, jsonb, text, char, text, int, text);

-- ---------- 3. Versioned configuration ----------
alter table tournaments
  add column language text not null default 'es' check (language in ('en','es')),
  add column allow_player_score_submission boolean not null default false,
  add column results_version int not null default 0;

alter table profiles add column preferred_language text check (preferred_language in ('en','es'));

insert into tournament_config_versions (tournament_id, version, config, changed_by)
  select id, config_version, config, owner_id from tournaments
  on conflict do nothing;

create function public.tournament_config_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare actor uuid := coalesce(nullif(current_setting('app.actor', true), '')::uuid, auth.uid());
begin
  if tg_op = 'INSERT' then
    new.config_version := 1;
    return new;
  end if;
  if new.config is distinct from old.config or new.format is distinct from old.format then
    if coalesce(current_setting('app.via_backend', true), '') <> 'on' then
      raise exception 'tournament rules can only be changed through the backend (impact check required)'
        using errcode = '42501';
    end if;
    if old.status in ('completed','cancelled') then
      raise exception 'rules of a % tournament cannot be changed', old.status;
    end if;
    if new.format is distinct from old.format and old.status not in ('draft','registration') then
      raise exception 'the format cannot change after the tournament has started';
    end if;
    new.config_version := old.config_version + 1;
  else
    new.config_version := old.config_version; -- not client-settable
  end if;
  if new.results_version <> old.results_version and coalesce(current_setting('app.via_backend', true), '') <> 'on' then
    raise exception 'results_version is managed by the backend' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger tournaments_config_guard before insert or update on tournaments
  for each row execute function tournament_config_guard();

create function public.tournament_config_record() returns trigger
language plpgsql security definer set search_path = public as $$
declare actor uuid := coalesce(nullif(current_setting('app.actor', true), '')::uuid, auth.uid(), new.owner_id);
begin
  if tg_op = 'INSERT' or new.config_version <> old.config_version then
    insert into tournament_config_versions (tournament_id, version, config, changed_by)
    values (new.id, new.config_version, new.config, actor);
  end if;
  return null;
end $$;
create trigger tournaments_config_record after insert or update on tournaments
  for each row execute function tournament_config_record();

-- Version rows are history: immutable.
create function public.config_versions_immutable() returns trigger language plpgsql as $$
begin raise exception 'tournament_config_versions is append-only'; end $$;
create trigger config_versions_no_update before update or delete on tournament_config_versions
  for each row execute function config_versions_immutable();

-- ---------- 4. Rests vs unavailability ----------
create table public.round_byes (
  round_id uuid not null,
  tournament_id uuid not null,
  participant_id uuid not null,
  reason text not null check (reason in ('rest','unavailable')),
  foreign key (round_id, tournament_id) references rounds(id, tournament_id) on delete cascade,
  foreign key (participant_id, tournament_id) references tournament_participants(id, tournament_id),
  primary key (round_id, participant_id)
);
alter table round_byes enable row level security;
create policy byes_read on round_byes for select using (is_public(tournament_id) or is_staff(tournament_id));

-- A participant is either on court or off court in a round, never both.
create function public.not_both_on_and_off() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'round_byes' then
    if exists (select 1 from match_participants where round_id = new.round_id and participant_id = new.participant_id) then
      raise exception 'participant % is on court in this round and cannot also be listed as off court', new.participant_id;
    end if;
  else
    if exists (select 1 from round_byes where round_id = new.round_id and participant_id = new.participant_id) then
      raise exception 'participant % is off court in this round and cannot be scheduled', new.participant_id;
    end if;
  end if;
  return new;
end $$;
create trigger round_byes_exclusive before insert or update on round_byes for each row execute function not_both_on_and_off();
create trigger match_participants_exclusive before insert or update on match_participants for each row execute function not_both_on_and_off();

-- ---------- 5. Results: player submissions, reproducibility ----------
alter table match_results
  add column submitted_side char(1) check (submitted_side in ('A','B')),
  add column config_version int,
  add column reviewed_by uuid references auth.users(id),
  add column reviewed_at timestamptz;
-- A player submission records which side submitted it; each side has at most one open submission.
create unique index match_results_one_open_per_side on match_results (match_id, submitted_side) where status in ('submitted','disputed');
alter table match_results add constraint confirmed_has_confirmer check (status <> 'confirmed' or confirmed_by is not null);

alter table standings_snapshots add column results_version int not null default 0;
alter table standings_snapshots add column warnings jsonb not null default '[]';
-- Strict ordering of snapshots (several can be written in one transaction, sharing now()).
alter table standings_snapshots add column seq bigint generated always as identity;
create index standings_latest on standings_snapshots (stage_id, seq desc);

alter table substitutions add column idempotency_key text unique;
alter table substitutions add column team_eligibility text not null default 'preserve' check (team_eligibility in ('preserve','reset'));

-- ---------- 6. Fix: public result visibility ----------
-- In migration 1 the unqualified `status` inside the EXISTS subquery resolved to matches.status, so the
-- public never saw any result. Qualify the column. Only confirmed results are public; submissions,
-- disputes and superseded revisions stay staff-only.
drop policy if exists results_read on match_results;
create policy results_read on match_results for select using (
  exists (select 1 from matches m where m.id = match_results.match_id and
          (is_staff(m.tournament_id) or (is_public(m.tournament_id) and match_results.status = 'confirmed'))));
-- Players may read their own submissions.
create policy results_read_own on match_results for select using (submitted_by = auth.uid());

-- Helper used by the backend and by RLS-aware clients alike.
create function public.player_participant_ids(t uuid, u uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select tp.id from tournament_participants tp join players p on p.id = tp.player_id
  where tp.tournament_id = t and p.user_id = u
$$;
