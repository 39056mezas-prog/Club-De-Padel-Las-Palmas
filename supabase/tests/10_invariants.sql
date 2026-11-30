-- Database invariant + permission checks. Every check ASSERTS: a failure raises an error and,
-- with ON_ERROR_STOP=1, makes the run exit non-zero. Runs on plain Postgres (with 00_supabase_stub.sql)
-- or on local Supabase (`supabase db reset`, then psql -f this file).
-- Everything runs in one transaction and is rolled back, so it never leaves data behind.
-- Checks only look at their own fixture rows, so they stay valid on a database that already holds other data
-- (for example tournaments left by scripts/edge-smoke.ts).
\set ON_ERROR_STOP 1
\set QUIET 1
begin;

-- ---------- helpers ----------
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
    if sqlstate = 'P0099' then
      raise exception 'FAIL [%]: expected an error matching /%/, but the statement succeeded', label, pattern;
    end if;
    if sqlerrm !~* pattern then
      raise exception 'FAIL [%]: got "%", expected /%/', label, sqlerrm, pattern;
    end if;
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
    raise exception 'done' using errcode = 'P0098'; -- roll back the subtransaction (and the role switch)
  exception when sqlstate 'P0098' then null;
  end;
  if got is distinct from expected then
    raise exception 'FAIL [%]: got %, expected %', label, coalesce(got, 'NULL'), expected;
  end if;
  raise notice 'PASS %', label;
end $$;

-- ---------- fixtures (superuser) ----------
insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000a1'), -- organizer
  ('00000000-0000-0000-0000-0000000000b2'), -- someone else
  ('00000000-0000-0000-0000-0000000000c3'); -- assistant

insert into tournaments (id, owner_id, name, format, visibility, status, config) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Public Americano', 'americano', 'public', 'in_progress', '{"v":1}'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'Private Cup', 'fixed_team', 'private', 'draft', '{"v":1}'),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'Old Cup', 'fixed_team', 'private', 'completed', '{"v":1}');
insert into tournament_staff values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c3', 'assistant');
insert into players (id, owner_id, display_name)
  select ('20000000-0000-0000-0000-00000000000' || g)::uuid, '00000000-0000-0000-0000-0000000000a1', 'Player ' || g from generate_series(1, 6) g;
insert into player_contacts values ('20000000-0000-0000-0000-000000000001', 'p1@example.com', '555-0101');
insert into tournament_participants (id, tournament_id, player_id)
  select ('30000000-0000-0000-0000-00000000000' || g)::uuid, '10000000-0000-0000-0000-000000000001', ('20000000-0000-0000-0000-00000000000' || g)::uuid from generate_series(1, 5) g;
insert into tournament_participants (id, tournament_id, player_id) values
  ('30000000-0000-0000-0000-000000000099', '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000006');
insert into courts (id, tournament_id, number) values ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1);
insert into stages (id, tournament_id, kind, position, name) values ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'qualifying', 1, 'Qualifying');
insert into rounds (id, tournament_id, stage_id, number) values ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 1);
insert into matches (id, tournament_id, round_id, court_id) values ('70000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001');
insert into match_sides values ('70000000-0000-0000-0000-000000000001', 'A', null), ('70000000-0000-0000-0000-000000000001', 'B', null);
insert into match_participants
  select '70000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
         case when g <= 2 then 'A' else 'B' end, ('30000000-0000-0000-0000-00000000000' || g)::uuid, ('30000000-0000-0000-0000-00000000000' || g)::uuid
  from generate_series(1, 4) g;
insert into round_byes values ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000005', 'rest');
insert into match_results (id, match_id, revision, score, status, idempotency_key, submitted_by, confirmed_by) values
  ('80000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 1, '{"a":15,"b":9}', 'confirmed', 'k1',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1');

-- ---------- data integrity ----------
select pg_temp.expect_fail('duplicate registration',
  $q$insert into tournament_participants (tournament_id, player_id) values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001')$q$,
  'tournament_participants_tournament_id_player_id_key');
select pg_temp.expect_fail('duplicate active player name (case/space-insensitive)',
  $q$insert into players (owner_id, display_name) values ('00000000-0000-0000-0000-0000000000a1', '  PLAYER 1 ')$q$, 'players_owner_name_uniq');
select pg_temp.expect_fail('player double-booked in one round',
  $q$insert into matches (id, tournament_id, round_id) values ('70000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001');
     insert into match_sides values ('70000000-0000-0000-0000-000000000002', 'A', null);
     insert into match_participants values ('70000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'A', '30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001')$q$,
  'match_participants_round_id_participant_id_key');
select pg_temp.expect_fail('resting player cannot also be scheduled',
  $q$insert into matches (id, tournament_id, round_id) values ('70000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001');
     insert into match_sides values ('70000000-0000-0000-0000-000000000003', 'A', null);
     insert into match_participants values ('70000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'A', '30000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000005')$q$,
  'off court');
select pg_temp.expect_fail('participant from another tournament cannot play here',
  $q$insert into match_participants values ('70000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'B', '30000000-0000-0000-0000-000000000099', '30000000-0000-0000-0000-000000000099')$q$,
  'foreign key');
select pg_temp.expect_fail('two confirmed results for one match',
  $q$insert into match_results (match_id, revision, score, status, idempotency_key, submitted_by, confirmed_by) values ('70000000-0000-0000-0000-000000000001', 2, '{"a":1,"b":23}', 'confirmed', 'k2', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1')$q$,
  'match_results_one_confirmed');
select pg_temp.expect_fail('idempotency key reused',
  $q$insert into match_results (match_id, revision, score, status, idempotency_key, submitted_by) values ('70000000-0000-0000-0000-000000000001', 3, '{"a":1,"b":23}', 'superseded', 'k1', '00000000-0000-0000-0000-0000000000a1')$q$,
  'idempotency_key');
select pg_temp.expect_fail('confirmed result needs a confirmer',
  $q$update match_results set confirmed_by = null where id = '80000000-0000-0000-0000-000000000001'$q$, 'confirmed_has_confirmer');
select pg_temp.expect_fail('audit log is append-only',
  $q$insert into audit_log (action, entity) values ('x', 'y'); delete from audit_log$q$, 'append-only');
select pg_temp.expect_fail('config history is append-only',
  $q$delete from tournament_config_versions$q$, 'append-only');
select pg_temp.expect_value('new tournament gets config version 1 recorded',
  $q$select count(*)::text from tournament_config_versions where tournament_id = '10000000-0000-0000-0000-000000000001' and version = 1$q$, '1');

-- ---------- configuration changes ----------
select pg_temp.expect_fail('client cannot change rules directly (even the owner)',
  $q$update tournaments set config = '{"v":2}' where id = '10000000-0000-0000-0000-000000000001'$q$, 'only be changed through the backend',
  'authenticated', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_value('owner can still rename; config_version is not client-settable',
  $q$with u as (update tournaments set name = 'Renamed', config_version = 99 where id = '10000000-0000-0000-0000-000000000001' returning config_version) select config_version::text from u$q$,
  '1', 'authenticated', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_fail('results_version is not client-settable',
  $q$update tournaments set results_version = 5 where id = '10000000-0000-0000-0000-000000000001'$q$, 'managed by the backend',
  'authenticated', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_value('backend rule change bumps the version and records history',
  $q$select set_config('app.via_backend', 'on', true), set_config('app.actor', '00000000-0000-0000-0000-0000000000a1', true);
     update tournaments set config = '{"v":2}' where id = '10000000-0000-0000-0000-000000000002';
     select string_agg(version::text || ':' || (config->>'v'), ',' order by version) from tournament_config_versions where tournament_id = '10000000-0000-0000-0000-000000000002'$q$,
  '1:1,2:2');
select pg_temp.expect_fail('rules of a completed tournament are frozen',
  $q$select set_config('app.via_backend', 'on', true); update tournaments set config = '{"v":9}' where id = '10000000-0000-0000-0000-000000000003'$q$, 'cannot be changed');
select pg_temp.expect_fail('format cannot change after start',
  $q$select set_config('app.via_backend', 'on', true); update tournaments set format = 'mexicano' where id = '10000000-0000-0000-0000-000000000001'$q$, 'format cannot change');

-- ---------- official state is backend-only ----------
select pg_temp.expect_fail('staff cannot insert matches directly',
  $q$insert into matches (tournament_id, round_id) values ('10000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001')$q$,
  'row-level security', 'authenticated', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_value('staff cannot mark a match completed directly (0 rows changed)',
  $q$with u as (update matches set status = 'completed' returning 1) select count(*)::text from u$q$, '0', 'authenticated', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_value('staff cannot swap players in a played match (0 rows changed)',
  $q$with u as (update match_participants set participant_id = '30000000-0000-0000-0000-000000000005' returning 1) select count(*)::text from u$q$, '0', 'authenticated', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_fail('staff cannot write results directly',
  $q$insert into match_results (match_id, revision, score, status, idempotency_key, submitted_by, confirmed_by) values ('70000000-0000-0000-0000-000000000001', 9, '{"a":24,"b":0}', 'confirmed', 'k9', auth.uid(), auth.uid())$q$,
  'row-level security', 'authenticated', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_fail('staff cannot write standings directly',
  $q$insert into standings_snapshots (tournament_id, config_version, engine_version, rows) values ('10000000-0000-0000-0000-000000000001', 1, 'x', '[]')$q$,
  'row-level security', 'authenticated', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_fail('staff cannot write substitutions directly',
  $q$insert into substitutions (tournament_id, out_participant_id, in_participant_id, method, credit_policy, from_round, reason, created_by) values ('10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000005', 'manual', 'keep_with_original', 2, 'x', auth.uid())$q$,
  'row-level security', 'authenticated', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_fail('old direct-call score RPC is gone',
  $q$select confirm_match_result('70000000-0000-0000-0000-000000000001', '{"a":24,"b":0}', 'normal', null, 'z', 1)$q$, 'does not exist',
  'authenticated', '00000000-0000-0000-0000-0000000000a1');

select pg_temp.expect_fail('staff cannot write the schedule generation log directly',
  $q$insert into schedule_generations (tournament_id, idempotency_key, mode, request, engine_version, created_by) values ('10000000-0000-0000-0000-000000000001', 'k-direct-1', 'append', '{}', 'x', auth.uid())$q$,
  'row-level security', 'authenticated', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_value('outsider cannot read the schedule generation log',
  $q$select count(*)::text from schedule_generations$q$, '0', 'authenticated', '00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect_fail('schedule generation log is append-only',
  $q$insert into schedule_generations (tournament_id, idempotency_key, mode, request, engine_version, created_by) values ('10000000-0000-0000-0000-000000000001', 'k-direct-2', 'append', '{}', 'x', '00000000-0000-0000-0000-0000000000a1');
     delete from schedule_generations where idempotency_key = 'k-direct-2'$q$, 'append-only');

-- ---------- visibility & privacy ----------
select pg_temp.expect_value('outsider sees only the public tournament',
  $q$select string_agg(name, ',' order by name) from tournaments where id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003')$q$, 'Public Americano', 'authenticated', '00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect_value('outsider sees no contact details',
  $q$select count(*)::text from player_contacts$q$, '0', 'authenticated', '00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect_value('assistant sees no contact details either',
  $q$select count(*)::text from player_contacts$q$, '0', 'authenticated', '00000000-0000-0000-0000-0000000000c3');
select pg_temp.expect_value('owner sees contact details',
  $q$select count(*)::text from player_contacts$q$, '1', 'authenticated', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_value('anonymous visitor sees public player names',
  $q$select count(*)::text from public_tournament_players where tournament_id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003')$q$, '5', 'anon', null);
select pg_temp.expect_value('anonymous visitor sees confirmed results of public tournaments',
  $q$select count(*)::text from match_results where match_id = '70000000-0000-0000-0000-000000000001'$q$, '1', 'anon', null);
select pg_temp.expect_value('anonymous visitor sees rests (byes) of public tournaments',
  $q$select count(*)::text from round_byes where tournament_id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003')$q$, '1', 'anon', null);
select pg_temp.expect_value('outsider cannot read the audit log',
  $q$select count(*)::text from audit_log$q$, '0', 'authenticated', '00000000-0000-0000-0000-0000000000b2');

\echo 'ALL DATABASE CHECKS PASSED'
rollback;
