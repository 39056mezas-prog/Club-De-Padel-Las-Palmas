// Integration-test fixtures: a fresh database per test file, migrations applied, realistic seeds.
// Requires a Postgres server: set PADEL_TEST_DB_URL to an admin connection URL
// (default postgres://postgres@127.0.0.1:5545/postgres). Works against the local Supabase database too:
// PADEL_TEST_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres (skips the auth stub there).
import { SQL } from 'bun';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateAmericanoSchedule, type RoundPlan } from '../../src/engine/index.ts';
import { defaultConfig, type TournamentConfig } from '../../src/server/config.ts';
import type { Sql } from '../../src/server/db.ts';

const ROOT = join(import.meta.dir, '..', '..');
const ADMIN_URL = process.env.PADEL_TEST_DB_URL ?? 'postgres://postgres@127.0.0.1:5545/postgres';

export interface TestDb {
  sql: Sql & { close(): Promise<void>; unsafe(q: string): Promise<unknown> };
  drop(): Promise<void>;
}

export async function makeDb(): Promise<TestDb> {
  const admin = new SQL(ADMIN_URL);
  const name = `padel_it_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  await admin.unsafe(`create database ${name}`);
  const url = ADMIN_URL.replace(/\/[^/?]*(\?|$)/, `/${name}$1`);
  const sql = new SQL(url, { max: 10 }) as any;
  const [{ has_auth }] = await sql`select exists (select 1 from information_schema.tables where table_schema = 'auth' and table_name = 'users') as has_auth`;
  if (!has_auth) await sql.unsafe(readFileSync(join(ROOT, 'supabase/tests/00_supabase_stub.sql'), 'utf8'));
  for (const f of readdirSync(join(ROOT, 'supabase/migrations')).sort()) {
    await sql.unsafe(readFileSync(join(ROOT, 'supabase/migrations', f), 'utf8'));
  }
  return {
    sql,
    async drop() {
      await sql.close();
      await admin.unsafe(`drop database if exists ${name} with (force)`);
      await admin.close();
    },
  };
}

export const uuid = () => crypto.randomUUID();

export async function makeUser(sql: Sql): Promise<string> {
  const id = uuid();
  await sql`insert into auth.users (id) values (${id})`;
  return id;
}

export interface Seeded {
  tournamentId: string;
  stageId: string;
  owner: string;
  admin: string;
  assistant: string;
  outsider: string;
  /** label (P01..) -> participant id */
  p: Record<string, string>;
  /** participant id -> label */
  label: Record<string, string>;
  /** label -> user id for players linked to accounts */
  playerUser: Record<string, string>;
  /** round number -> match ids in court order */
  matches: Record<number, string[]>;
  rounds: RoundPlan[];
  roundIds: Record<number, string>;
}

export async function seedAmericano(
  sql: Sql,
  o: { players: number; courts: number; rounds: number; config?: Partial<TournamentConfig>; allowPlayerSubmission?: boolean; status?: string; waitlist?: number; seed?: string },
): Promise<Seeded> {
  const owner = await makeUser(sql);
  const admin = await makeUser(sql);
  const assistant = await makeUser(sql);
  const outsider = await makeUser(sql);
  const tournamentId = uuid();
  const config = { ...defaultConfig('americano'), ...(o.config ?? {}) };
  await sql`insert into tournaments (id, owner_id, name, format, status, visibility, config, allow_player_score_submission)
            values (${tournamentId}, ${owner}, 'IT Americano', 'americano', ${o.status ?? 'in_progress'}, 'public',
                    ${JSON.stringify(config)}::jsonb, ${o.allowPlayerSubmission ?? false})`;
  await sql`insert into tournament_staff values (${tournamentId}, ${admin}, 'admin'), (${tournamentId}, ${assistant}, 'assistant')`;
  const p: Record<string, string> = {};
  const label: Record<string, string> = {};
  const playerUser: Record<string, string> = {};
  const total = o.players + (o.waitlist ?? 0);
  for (let i = 1; i <= total; i++) {
    const l = `P${String(i).padStart(2, '0')}`;
    const user = await makeUser(sql);
    const [pl] = await sql`insert into players (owner_id, user_id, display_name) values (${owner}, ${user}, ${l}) returning id`;
    const waitlisted = i > o.players;
    const [tp] = await sql`insert into tournament_participants (tournament_id, player_id, status, waitlist_position)
      values (${tournamentId}, ${pl.id}, ${waitlisted ? 'waitlisted' : 'registered'}, ${waitlisted ? i - o.players : null}) returning id`;
    p[l] = tp.id;
    label[tp.id] = l;
    playerUser[l] = user;
  }
  const courtIds: string[] = [];
  for (let c = 1; c <= o.courts; c++) {
    const [row] = await sql`insert into courts (tournament_id, number) values (${tournamentId}, ${c}) returning id`;
    courtIds.push(row.id);
  }
  const [stage] = await sql`insert into stages (tournament_id, kind, position, name) values (${tournamentId}, 'qualifying', 1, 'Qualifying') returning id`;
  const labels = Object.keys(p).slice(0, o.players);
  const gen = generateAmericanoSchedule(
    { courts: o.courts, rounds: o.rounds, partnerRepeats: 'minimize', opponentRepeats: 'minimize', balanceBySkill: false, seed: o.seed ?? 'it' },
    { players: labels, lockedRounds: [] },
  );
  if (!gen.ok) throw new Error(JSON.stringify(gen.issues));
  const matches: Record<number, string[]> = {};
  const roundIds: Record<number, string> = {};
  for (const r of gen.value.rounds) {
    const [rd] = await sql`insert into rounds (tournament_id, stage_id, number, status, generator_seed) values (${tournamentId}, ${stage.id}, ${r.round}, 'published', 'it') returning id`;
    roundIds[r.round] = rd.id;
    matches[r.round] = [];
    for (const m of r.matches) {
      const [mm] = await sql`insert into matches (tournament_id, round_id, court_id, status) values (${tournamentId}, ${rd.id}, ${courtIds[m.court - 1]}, 'ready') returning id`;
      matches[r.round].push(mm.id);
      for (const side of ['A', 'B'] as const) {
        await sql`insert into match_sides (match_id, side) values (${mm.id}, ${side})`;
        for (const l of side === 'A' ? m.sideA : m.sideB) {
          await sql`insert into match_participants (match_id, round_id, tournament_id, side, participant_id, credited_participant_id)
                    values (${mm.id}, ${rd.id}, ${tournamentId}, ${side}, ${p[l]}, ${p[l]})`;
        }
      }
    }
    for (const l of r.resting) {
      await sql`insert into round_byes values (${rd.id}, ${tournamentId}, ${p[l]}, 'rest')`;
    }
  }
  return { tournamentId, stageId: stage.id, owner, admin, assistant, outsider, p, label, playerUser, matches, rounds: gen.value.rounds, roundIds };
}

/** Labels on each side of a seeded match. */
export async function sidesOf(sql: Sql, s: Seeded, matchId: string): Promise<{ A: string[]; B: string[] }> {
  const rows = await sql`select side, participant_id from match_participants where match_id = ${matchId} order by participant_id`;
  return {
    A: rows.filter((r) => r.side === 'A').map((r) => s.label[r.participant_id] ?? r.participant_id).sort(),
    B: rows.filter((r) => r.side === 'B').map((r) => s.label[r.participant_id] ?? r.participant_id).sort(),
  };
}

export async function version(sql: Sql, matchId: string): Promise<number> {
  const [m] = await sql`select version from matches where id = ${matchId}`;
  return m.version;
}

let k = 0;
export const key = () => `test-key-${Date.now()}-${++k}`;

export interface Roster {
  tournamentId: string;
  owner: string;
  admin: string;
  assistant: string;
  outsider: string;
  p: Record<string, string>;
  label: Record<string, string>;
  teams: string[];
  courts: string[];
}

/** A tournament with players, courts (and optionally fixed teams) but no schedule yet. */
export async function seedRoster(
  sql: Sql,
  o: { format: string; players: number; courts: number; config?: Partial<TournamentConfig>; status?: string; teams?: boolean; skill?: boolean },
): Promise<Roster> {
  const owner = await makeUser(sql);
  const admin = await makeUser(sql);
  const assistant = await makeUser(sql);
  const outsider = await makeUser(sql);
  const tournamentId = uuid();
  const config = { ...defaultConfig(o.format), ...(o.config ?? {}) };
  await sql`insert into tournaments (id, owner_id, name, format, status, visibility, config)
            values (${tournamentId}, ${owner}, ${'IT ' + o.format}, ${o.format}, ${o.status ?? 'registration'}, 'public', ${JSON.stringify(config)}::text::jsonb)`;
  await sql`insert into tournament_staff values (${tournamentId}, ${admin}, 'admin'), (${tournamentId}, ${assistant}, 'assistant')`;
  const p: Record<string, string> = {};
  const label: Record<string, string> = {};
  for (let i = 1; i <= o.players; i++) {
    const l = `P${String(i).padStart(2, '0')}`;
    const [pl] = await sql`insert into players (owner_id, display_name, skill_level) values (${owner}, ${l}, ${o.skill ? 10 - (i % 10) : null}) returning id`;
    const [tp] = await sql`insert into tournament_participants (tournament_id, player_id, registered_at)
                           values (${tournamentId}, ${pl.id}, now() + make_interval(secs => ${i})) returning id`;
    p[l] = tp.id;
    label[tp.id] = l;
  }
  const courts: string[] = [];
  for (let c = 1; c <= o.courts; c++) {
    const [row] = await sql`insert into courts (tournament_id, number) values (${tournamentId}, ${c}) returning id`;
    courts.push(row.id);
  }
  const teams: string[] = [];
  if (o.teams) {
    for (let i = 0; i + 1 < o.players; i += 2) {
      const [t] = await sql`insert into teams (tournament_id, name, seed) values (${tournamentId}, ${'T' + (i / 2 + 1)}, ${i / 2 + 1}) returning id`;
      const members = [Object.values(p)[i], Object.values(p)[i + 1]];
      for (const m of members) await sql`insert into team_members (tournament_id, team_id, participant_id) values (${tournamentId}, ${t.id}, ${m})`;
      teams.push(t.id);
    }
  }
  return { tournamentId, owner, admin, assistant, outsider, p, label, teams, courts };
}

export async function roundCount(sql: Sql, tournamentId: string): Promise<number> {
  const [r] = await sql`select count(*)::int as n from rounds where tournament_id = ${tournamentId}`;
  return r.n;
}
