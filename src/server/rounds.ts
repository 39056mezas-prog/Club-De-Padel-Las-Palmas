// Round and match generation through the backend.
//
// One planning function (pure engine + data loaded from the DB) is shared by preview and generate, so a
// preview shows exactly what generate would write. Generate runs in one transaction with the tournament
// row locked: validation, idempotency, optimistic concurrency, writes and audit either all happen or none do.
import type { CompetitorId, FixedTeamStructure, Issue, RoundPlan } from '../engine/index.ts';
import {
  ENGINE_VERSION, generateAmericanoSchedule, generateMexicanoRound, planFixedTeam, seedTeams, validateFixedTeam,
} from '../engine/index.ts';
import type { Sql } from './db.ts';
import { audit, backendTx, conflict, invalid, json, notFound, requireString, requireUuid } from './db.ts';
import { requireAdmin, requireStaff } from './access.ts';
import { TEAM_FORMATS, validateConfig, type TournamentConfig } from './config.ts';
import { latestStandings } from './standings.ts';
import { insertKnockout } from './bracket.ts';

export type GenerationMode = 'append' | 'regenerate_unplayed';

export interface PlanInput {
  actorId: string;
  tournamentId: string;
  mode?: GenerationMode;
  /** Americano: how many rounds to add (default: all remaining). Ignored by other formats. */
  count?: number;
  /** Participants who cannot play the FIRST generated round (late arrival). Not counted as rests. */
  unavailable?: string[];
}

export interface GenerateInput extends PlanInput {
  /** Unique per user action; a replay returns the original response. */
  idempotencyKey: string;
  /** Number of rounds the client saw in the tournament; protects against concurrent generation. */
  expectedRoundCount: number;
}

export interface PlannedSide { participantId: string; name: string }
export interface PlannedMatchOut {
  matchId?: string;
  court: { number: number; id?: string } | null;
  teamA?: string | null;
  teamB?: string | null;
  sideA: PlannedSide[];
  sideB: PlannedSide[];
}
export interface PlannedRoundOut {
  roundId?: string;
  stage: string;
  number: number;
  label: string;
  matches: PlannedMatchOut[];
  resting: PlannedSide[];
  unavailable: PlannedSide[];
}
export interface GenerationResponse {
  generationId?: string;
  replayed: boolean;
  format: string;
  mode: GenerationMode;
  removedRounds: number;
  rounds: PlannedRoundOut[];
  /** For a fixed-team single elimination the bracket replaces round-by-round output. */
  bracket?: { stageId: string; matches: Record<string, string> };
  warnings: Issue[];
  totalRounds: number;
}

const ELIGIBLE = ['registered', 'checked_in', 'substitute'];

// ------------------------------------------------------------------ context

interface Ctx {
  t: { id: string; status: string; format: string; config_version: number };
  cfg: TournamentConfig;
  courts: { id: string; number: number }[];
  players: { id: string; name: string; skill: number | null; status: string }[];
  names: Map<string, string>;
  totalRounds: number;
}

async function loadCtx(tx: Sql, tournamentId: string, lock: boolean): Promise<Ctx> {
  const [t] = lock
    ? await tx`select id, status, format, config, config_version from tournaments where id = ${tournamentId} for update`
    : await tx`select id, status, format, config, config_version from tournaments where id = ${tournamentId}`;
  if (!t) throw notFound('Tournament');
  const v = validateConfig(json(t.config));
  if (!v.config) throw invalid('config_invalid', 'The tournament rules are invalid; fix them before generating a schedule.', v.issues);
  const courts = await tx`select id, number from courts where tournament_id = ${tournamentId} and active order by number`;
  const ps = await tx`select tp.id, tp.status, p.display_name, p.skill_level from tournament_participants tp join players p on p.id = tp.player_id
                      where tp.tournament_id = ${tournamentId} order by tp.registered_at, tp.id`;
  const names = new Map(ps.map((r) => [r.id as string, r.display_name as string]));
  const requireCheckIn = !!v.config.schedule?.requireCheckIn;
  const players = ps
    .filter((r) => (requireCheckIn ? r.status === 'checked_in' : ELIGIBLE.includes(r.status)))
    .map((r) => ({ id: r.id as string, name: r.display_name as string, skill: r.skill_level === null ? null : Number(r.skill_level), status: r.status as string }));
  const [rc] = await tx`select count(*)::int as n from rounds where tournament_id = ${tournamentId}`;
  return { t: { id: t.id, status: t.status, format: t.format, config_version: t.config_version }, cfg: v.config, courts: courts as any, players, names, totalRounds: rc.n };
}

/** Rounds of a stage as engine RoundPlans (sides = participant ids), with started/unstarted flags. */
async function loadStageRounds(tx: Sql, stageId: string) {
  const rows = await tx`
    select r.id, r.number,
      (select json_agg(json_build_object('m', m.id, 'c', c.number, 'st', m.status,
               'res', exists (select 1 from match_results mr where mr.match_id = m.id),
               'p', (select json_agg(json_build_object('id', mp.participant_id, 's', mp.side) order by mp.participant_id)
                     from match_participants mp where mp.match_id = m.id)) order by c.number nulls last, m.id)
         from matches m left join courts c on c.id = m.court_id where m.round_id = r.id) as matches,
      (select json_agg(json_build_object('id', b.participant_id, 'reason', b.reason)) from round_byes b where b.round_id = r.id) as byes
    from rounds r where r.stage_id = ${stageId} order by r.number`;
  return rows.map((r) => {
    const ms = json<any[]>(r.matches) ?? [];
    const byes = json<{ id: string; reason: string }[]>(r.byes) ?? [];
    const started = ms.some((m) => m.res || !['scheduled', 'ready'].includes(m.st));
    const finished = ms.length > 0 && ms.every((m) => ['completed', 'abandoned', 'cancelled'].includes(m.st));
    const plan: RoundPlan = {
      round: r.number,
      matches: ms.map((m, i) => {
        const p = (m.p ?? []) as { id: string; s: string }[];
        return { court: m.c ?? i + 1, sideA: p.filter((x) => x.s === 'A').map((x) => x.id), sideB: p.filter((x) => x.s === 'B').map((x) => x.id) };
      }),
      resting: byes.filter((b) => b.reason === 'rest').map((b) => b.id),
      unavailable: byes.filter((b) => b.reason === 'unavailable').map((b) => b.id),
    };
    return { id: r.id as string, number: r.number as number, started, finished, plan };
  });
}

// ------------------------------------------------------------------ planning

type Plan =
  | { kind: 'rounds'; stage: { id?: string; kind: 'qualifying'; name: string }; removeRoundIds: string[]; rounds: RoundPlan[]; warnings: Issue[]; seed: string }
  | { kind: 'team'; structure: FixedTeamStructure; removeStageIds: string[]; teams: TeamInfo[]; seeded: string[]; warnings: Issue[] };

interface TeamInfo { id: string; name: string; members: string[] }

const engineIssue = (issues: Issue[]) => invalid(issues[0].code, issues[0].message, issues);

async function plan(tx: Sql, ctx: Ctx, input: PlanInput): Promise<Plan> {
  const mode = input.mode ?? 'append';
  if (!['append', 'regenerate_unplayed'].includes(mode)) throw invalid('bad_request', 'mode must be append or regenerate_unplayed.');
  if (['knockout', 'completed', 'cancelled'].includes(ctx.t.status)) {
    throw conflict('tournament_closed_for_scheduling', `Rounds can't be generated while the tournament is ${ctx.t.status}.`);
  }
  if (ctx.courts.length === 0) throw invalid('no_courts', 'Add at least one active court before generating a schedule.');
  const unavailable = input.unavailable ?? [];
  if (!Array.isArray(unavailable) || unavailable.some((u) => typeof u !== 'string')) throw invalid('bad_request', 'unavailable must be a list of participant ids.');
  const eligibleIds = new Set(ctx.players.map((p) => p.id));
  const strangers = unavailable.filter((u) => !eligibleIds.has(u));
  if (strangers.length) throw invalid('unavailable_unknown', 'Players marked unavailable must be eligible participants of this tournament.', strangers);

  return TEAM_FORMATS.has(ctx.t.format) ? planTeams(tx, ctx, mode) : planIndividual(tx, ctx, input, mode, unavailable);
}

async function planIndividual(tx: Sql, ctx: Ctx, input: PlanInput, mode: GenerationMode, unavailable: string[]): Promise<Plan> {
  const fmt = ctx.t.format;
  if (fmt !== 'americano' && fmt !== 'mexicano') {
    throw invalid('format_not_supported', `Schedule generation for "${fmt}" is not available yet (supported: americano, mexicano, fixed_team, round_robin).`);
  }
  const sched = ctx.cfg.schedule ?? {};
  if (!sched.rounds) throw invalid('rounds_missing', 'Set the number of rounds (schedule.rounds) before generating.');
  const [stageRow] = await tx`select id from stages where tournament_id = ${ctx.t.id} and kind = 'qualifying' order by position limit 1`;
  const existing = stageRow ? await loadStageRounds(tx, stageRow.id) : [];

  let locked = existing;
  let remove: typeof existing = [];
  if (mode === 'regenerate_unplayed') {
    const lastStarted = Math.max(0, ...existing.filter((r) => r.started).map((r) => r.number));
    remove = existing.filter((r) => r.number > lastStarted);
    locked = existing.filter((r) => r.number <= lastStarted);
    if (remove.length === 0) throw conflict('nothing_to_regenerate', 'Every existing round has already started; there are no unplayed rounds to regenerate.');
  }
  const L = locked.length;
  if (L >= sched.rounds) throw conflict('schedule_complete', `All ${sched.rounds} rounds already exist.`);

  const players = ctx.players.map((p) => p.id);
  const seed = ctx.t.id;
  let rounds: RoundPlan[];
  let warnings: Issue[];
  if (fmt === 'americano') {
    const count = input.count === undefined ? sched.rounds - L : input.count;
    if (!Number.isInteger(count) || count < 1) throw invalid('bad_request', 'count must be 1 or more.');
    const target = Math.min(sched.rounds, L + count);
    const skill = Object.fromEntries(ctx.players.map((p) => [p.id, p.skill ?? 0]));
    const r = generateAmericanoSchedule(
      {
        courts: ctx.courts.length, rounds: target, partnerRepeats: sched.partnerRepeats ?? 'minimize', opponentRepeats: sched.opponentRepeats ?? 'minimize',
        balanceBySkill: !!sched.balanceBySkill, skill, seed,
      },
      { players, lockedRounds: locked.map((x) => x.plan), unavailable: unavailable.length ? { [L + 1]: unavailable } : undefined },
    );
    if (!r.ok) throw engineIssue(r.issues);
    rounds = r.value.rounds.slice(L);
    warnings = r.warnings;
    if (input.count !== undefined && L + count > sched.rounds) {
      warnings.push({ code: 'rounds.capped', message: `Only ${sched.rounds - L} round(s) remain; generated those.`, severity: 'warning' });
    }
  } else {
    if (L > 0 && !locked[L - 1].finished) {
      throw conflict('previous_round_open', `Round ${L} must be finished (all results confirmed) before Mexicano round ${L + 1} can be generated from the standings.`);
    }
    const ranking = stageRow && L > 0 ? ((await latestStandings(tx, stageRow.id)) ?? []).map((s) => s.competitor) : [];
    const mx = sched.mexicano ?? {};
    const skill = Object.fromEntries(ctx.players.filter((p) => p.skill !== null).map((p) => [p.id, p.skill!]));
    const r = generateMexicanoRound(
      {
        courts: ctx.courts.length, rounds: sched.rounds, pattern: mx.pattern ?? '1+4_vs_2+3', avoidRepeatPartners: mx.avoidRepeatPartners ?? true,
        firstRound: mx.firstRound ?? 'random', skill: mx.firstRound === 'skill' ? skill : undefined, seed,
      },
      players, ranking, locked.map((x) => x.plan), L + 1, unavailable,
    );
    if (!r.ok) throw engineIssue(r.issues);
    rounds = [r.value];
    warnings = r.warnings;
    if (input.count !== undefined && input.count !== 1) {
      warnings.push({ code: 'mexicano.one_round', message: 'Mexicano generates one round at a time (each depends on the standings).', severity: 'warning' });
    }
  }
  // Defense in depth: never write a round that double-books a player or a court.
  for (const r of rounds) {
    const on = r.matches.flatMap((m) => [...m.sideA, ...m.sideB]);
    if (new Set(on).size !== on.length) throw new Error(`engine produced a double-booked player in round ${r.round}`);
    const cs = r.matches.map((m) => m.court);
    if (new Set(cs).size !== cs.length || cs.some((c) => c < 1 || c > ctx.courts.length)) throw new Error(`engine produced an invalid court in round ${r.round}`);
  }
  return {
    kind: 'rounds', stage: { id: stageRow?.id, kind: 'qualifying', name: 'Qualifying' },
    removeRoundIds: remove.map((r) => r.id), rounds, warnings, seed,
  };
}

async function planTeams(tx: Sql, ctx: Ctx, mode: GenerationMode): Promise<Plan> {
  const sched = ctx.cfg.schedule ?? {};
  const structure: FixedTeamStructure | undefined = sched.fixedTeam ?? (ctx.t.format === 'round_robin' ? { kind: 'round_robin' } : undefined);
  if (!structure) throw invalid('structure_missing', 'Choose the tournament structure (schedule.fixedTeam: single elimination, round robin, or groups + knockout).');

  const stages = await tx`select id from stages where tournament_id = ${ctx.t.id}`;
  if (stages.length && mode === 'append') throw conflict('schedule_exists', 'The schedule already exists. Use regenerate to rebuild it while no match has started.');
  if (stages.length) {
    const [started] = await tx`select count(*)::int as n from matches m where m.tournament_id = ${ctx.t.id}
                               and (m.status not in ('scheduled','ready') or exists (select 1 from match_results r where r.match_id = m.id))`;
    if (started.n > 0) throw conflict('schedule_started', 'Matches have already started; a fixed-team schedule can only be rebuilt before any match is played.');
  }

  const rows = await tx`
    select t.id, coalesce(t.name, '') as name, t.seed,
      (select json_agg(tm.participant_id order by tm.participant_id) from team_members tm
         join tournament_participants tp on tp.id = tm.participant_id
        where tm.team_id = t.id and tm.left_at is null and tp.status = any (${'{' + ELIGIBLE.join(',') + '}'}::text[])) as members,
      (select count(*)::int from team_members tm where tm.team_id = t.id and tm.left_at is null) as all_members
    from teams t where t.tournament_id = ${ctx.t.id} and t.status = 'active'
    order by t.seed nulls last, t.name, t.id`;
  const teams: TeamInfo[] = rows.map((r) => ({ id: r.id, name: r.name || 'Team', members: json<string[]>(r.members) ?? [] }));
  const incomplete = rows.filter((r) => (json<string[]>(r.members) ?? []).length !== 2 || r.all_members !== 2);
  if (incomplete.length) {
    throw invalid('team_incomplete', `Every team needs exactly 2 active players. Fix: ${incomplete.map((r) => r.name || r.id).join(', ')}.`, incomplete.map((r) => r.id));
  }
  const issues = validateFixedTeam(structure, teams.length, ctx.courts.length);
  if (issues.some((i) => i.severity === 'error')) throw engineIssue(issues.filter((i) => i.severity === 'error'));

  const method = sched.seeding ?? 'registration';
  let manual: string[] | undefined;
  if (method === 'manual') {
    const seeds = rows.map((r) => r.seed);
    if (seeds.some((x) => x === null) || new Set(seeds).size !== seeds.length) throw invalid('seeding_incomplete', 'Manual seeding needs a unique seed number for every team.');
    manual = rows.map((r) => r.id); // already ordered by seed
  }
  const seeded = seedTeams(teams.map((t) => t.id), method, ctx.t.id, manual);
  if (!seeded.ok) throw engineIssue(seeded.issues);
  return { kind: 'team', structure, removeStageIds: stages.map((s) => s.id), teams, seeded: seeded.value, warnings: issues.filter((i) => i.severity === 'warning') };
}

// ------------------------------------------------------------------ output helpers

function describeRound(ctx: Ctx, stage: string, r: RoundPlan, teamName?: Map<string, string>, members?: Map<string, string[]>): PlannedRoundOut {
  const side = (ids: CompetitorId[]) =>
    members ? ids.flatMap((t) => members.get(t)!).map((p) => ({ participantId: p, name: ctx.names.get(p) ?? p })) : ids.map((p) => ({ participantId: p, name: ctx.names.get(p) ?? p }));
  return {
    stage,
    number: r.round,
    label: r.label ?? `Round ${r.round}`,
    matches: r.matches.map((m) => ({
      court: { number: ctx.courts[m.court - 1].number, id: ctx.courts[m.court - 1].id },
      teamA: members ? (teamName!.get(m.sideA[0]) ?? m.sideA[0]) : undefined,
      teamB: members ? (teamName!.get(m.sideB[0]) ?? m.sideB[0]) : undefined,
      sideA: side(m.sideA),
      sideB: side(m.sideB),
    })),
    resting: (members ? r.resting.flatMap((t) => members.get(t) ?? []) : r.resting).map((p) => ({ participantId: p, name: ctx.names.get(p) ?? p })),
    unavailable: (r.unavailable ?? []).map((p) => ({ participantId: p, name: ctx.names.get(p) ?? p })),
  };
}

function planToOutput(ctx: Ctx, p: Plan): PlannedRoundOut[] {
  if (p.kind === 'rounds') return p.rounds.map((r) => describeRound(ctx, p.stage.name, r));
  const teamName = new Map(p.teams.map((t) => [t.id, t.name]));
  const members = new Map(p.teams.map((t) => [t.id, t.members]));
  const fx = planFixedTeam(p.structure, p.seeded, ctx.courts.length);
  if (!fx.ok) throw engineIssue(fx.issues);
  if (fx.value.kind === 'round_robin') return fx.value.rounds.map((r) => describeRound(ctx, 'Round robin', r, teamName, members));
  if (fx.value.kind === 'groups_knockout') {
    return fx.value.groups.flatMap((g) => g.rounds.map((r) => describeRound(ctx, `Group ${g.label}`, r, teamName, members)));
  }
  return []; // single elimination: described as a bracket
}

// ------------------------------------------------------------------ public operations

/** Shows exactly what `generateRounds` would create. Writes nothing. Staff only. */
export async function previewRounds(sql: Sql, input: PlanInput): Promise<GenerationResponse> {
  requireUuid(input.tournamentId, 'tournamentId');
  return sql.begin(async (tx) => {
    await requireStaff(tx, input.tournamentId, input.actorId);
    const ctx = await loadCtx(tx, input.tournamentId, false);
    const p = await plan(tx, ctx, input);
    return {
      replayed: false, format: ctx.t.format, mode: input.mode ?? 'append',
      removedRounds: p.kind === 'rounds' ? p.removeRoundIds.length : 0,
      rounds: planToOutput(ctx, p), warnings: p.warnings, totalRounds: ctx.totalRounds,
    };
  });
}

const requestFingerprint = (i: GenerateInput) =>
  JSON.stringify({ t: i.tournamentId, mode: i.mode ?? 'append', count: i.count ?? null, unavailable: [...(i.unavailable ?? [])].sort() });

/** Generates and stores rounds and matches (owner/admin). All-or-nothing; safe to retry with the same key. */
export async function generateRounds(sql: Sql, input: GenerateInput): Promise<GenerationResponse> {
  requireUuid(input.tournamentId, 'tournamentId');
  requireString(input.idempotencyKey, 'idempotencyKey', { min: 8, max: 200 });
  if (!Number.isInteger(input.expectedRoundCount) || input.expectedRoundCount < 0) throw invalid('bad_request', 'expectedRoundCount is required.');
  for (const u of input.unavailable ?? []) requireUuid(u, 'unavailable[]');

  return backendTx(sql, input.actorId, async (tx) => {
    await requireAdmin(tx, input.tournamentId, input.actorId);
    const ctx = await loadCtx(tx, input.tournamentId, true); // locks the tournament row: generations serialize

    const [prev] = await tx`select id, tournament_id, request, response from schedule_generations where idempotency_key = ${input.idempotencyKey}`;
    if (prev) {
      if (prev.tournament_id !== input.tournamentId || JSON.stringify(json(prev.request)) !== requestFingerprint(input)) {
        throw conflict('idempotency_key_reused', 'This request key was already used for a different schedule request.');
      }
      return { ...json<GenerationResponse>(prev.response), replayed: true };
    }
    if (ctx.totalRounds !== input.expectedRoundCount) {
      throw conflict('stale_schedule', 'The schedule changed since you loaded it (someone else generated rounds). Reload and try again.', { currentRoundCount: ctx.totalRounds });
    }

    const p = await plan(tx, ctx, input);
    const mode = input.mode ?? 'append';
    const [gen] = await tx`insert into schedule_generations (tournament_id, idempotency_key, mode, request, engine_version, removed_rounds, created_by)
      values (${input.tournamentId}, ${input.idempotencyKey}, ${mode}, ${requestFingerprint(input)}::text::jsonb, ${ENGINE_VERSION},
              ${p.kind === 'rounds' ? p.removeRoundIds.length : p.removeStageIds.length}, ${input.actorId})
      returning id`;

    let rounds: PlannedRoundOut[] = [];
    let bracket: GenerationResponse['bracket'];
    if (p.kind === 'rounds') {
      if (p.removeRoundIds.length) {
        await tx`delete from rounds where id in (select jsonb_array_elements_text(${JSON.stringify(p.removeRoundIds)}::text::jsonb)::uuid)`;
      }
      let stageId = p.stage.id;
      if (!stageId) {
        const [st] = await tx`insert into stages (tournament_id, kind, position, name)
          values (${input.tournamentId}, 'qualifying', (select coalesce(max(position), 0) + 1 from stages where tournament_id = ${input.tournamentId}), ${p.stage.name})
          returning id`;
        stageId = st.id;
      }
      for (const r of p.rounds) {
        rounds.push(await insertRound(tx, ctx, stageId!, r, gen.id, p.seed, p.stage.name));
      }
    } else {
      for (const id of p.removeStageIds) await tx`delete from stages where id = ${id}`;
      const res = await insertTeamSchedule(tx, ctx, p, gen.id, input.actorId);
      rounds = res.rounds;
      bracket = res.bracket;
    }
    if (ctx.t.status !== 'knockout') {
      await tx`update tournaments set status = 'in_progress' where id = ${input.tournamentId} and status in ('draft','registration')`;
    }
    const [total] = await tx`select count(*)::int as n from rounds where tournament_id = ${input.tournamentId}`;
    const response: GenerationResponse = {
      generationId: gen.id, replayed: false, format: ctx.t.format, mode,
      removedRounds: p.kind === 'rounds' ? p.removeRoundIds.length : p.removeStageIds.length,
      rounds, bracket, warnings: p.warnings, totalRounds: total.n,
    };
    await tx`update schedule_generations set response = ${JSON.stringify(response)}::text::jsonb where id = ${gen.id}`;
    await audit(tx, {
      tournamentId: input.tournamentId, actor: input.actorId, action: mode === 'append' ? 'schedule.generate' : 'schedule.regenerate',
      entity: 'schedule_generation', entityId: gen.id,
      after: { rounds: rounds.map((r) => `${r.stage} ${r.number}`), matches: rounds.reduce((n, r) => n + r.matches.length, 0), removed: response.removedRounds },
    });
    return response;
  });
}

async function insertRound(tx: Sql, ctx: Ctx, stageId: string, r: RoundPlan, generationId: string, seed: string, stageName: string,
  teams?: { name: Map<string, string>; members: Map<string, string[]> }): Promise<PlannedRoundOut> {
  const label = r.label ?? `Round ${r.round}`;
  const [rd] = await tx`insert into rounds (tournament_id, stage_id, number, status, generator_seed, generator_version, generation_id, label)
    values (${ctx.t.id}, ${stageId}, ${r.round}, 'published', ${seed}, ${ENGINE_VERSION}, ${generationId}, ${label}) returning id`;
  const out = describeRound(ctx, stageName, r, teams?.name, teams?.members);
  out.roundId = rd.id;
  for (let i = 0; i < r.matches.length; i++) {
    const m = r.matches[i];
    const court = ctx.courts[m.court - 1];
    const [mm] = await tx`insert into matches (tournament_id, round_id, court_id, status) values (${ctx.t.id}, ${rd.id}, ${court.id}, 'ready') returning id`;
    out.matches[i].matchId = mm.id;
    for (const [side, ids] of [['A', m.sideA], ['B', m.sideB]] as const) {
      const teamId = teams ? ids[0] : null;
      await tx`insert into match_sides (match_id, side, team_id) values (${mm.id}, ${side}, ${teamId})`;
      const players = teams ? teams.members.get(ids[0])! : ids;
      for (const p of players) {
        await tx`insert into match_participants (match_id, round_id, tournament_id, side, participant_id, credited_participant_id)
                 values (${mm.id}, ${rd.id}, ${ctx.t.id}, ${side}, ${p}, ${p})`;
      }
    }
  }
  // Individual formats record rests (rest compensation, fairness). Team formats don't: a team waiting for its
  // time slot is not resting, and team standings never use rests.
  if (!teams) for (const p of r.resting) await tx`insert into round_byes values (${rd.id}, ${ctx.t.id}, ${p}, 'rest')`;
  for (const p of r.unavailable ?? []) await tx`insert into round_byes values (${rd.id}, ${ctx.t.id}, ${p}, 'unavailable')`;
  return out;
}

async function insertTeamSchedule(tx: Sql, ctx: Ctx, p: Extract<Plan, { kind: 'team' }>, generationId: string, actorId: string) {
  const name = new Map(p.teams.map((t) => [t.id, t.name]));
  const members = new Map(p.teams.map((t) => [t.id, t.members]));
  const fx = planFixedTeam(p.structure, p.seeded, ctx.courts.length);
  if (!fx.ok) throw engineIssue(fx.issues);
  const rounds: PlannedRoundOut[] = [];
  if (fx.value.kind === 'single_elimination') {
    const s = p.structure as Extract<FixedTeamStructure, { kind: 'single_elimination' }>;
    const bracket = await insertKnockout(tx, {
      actorId, tournamentId: ctx.t.id, thirdPlace: s.thirdPlace, name: 'Knockout', generationId,
      entrants: p.seeded.map((id) => ({ teamId: id, participants: members.get(id)! })),
    });
    return { rounds, bracket };
  }
  const groups = fx.value.kind === 'round_robin'
    ? [{ label: null as string | null, stageName: 'Round robin', teams: p.seeded, rounds: fx.value.rounds }]
    : fx.value.groups.map((g) => ({ label: g.label, stageName: `Group ${g.label}`, teams: g.teams, rounds: g.rounds }));
  let position = 1;
  for (const g of groups) {
    const cfg = g.label ? { group: g.label, ...(p.structure.kind === 'groups_knockout' ? { advancePerGroup: p.structure.advancePerGroup, thirdPlace: p.structure.thirdPlace } : {}) } : {};
    const [st] = await tx`insert into stages (tournament_id, kind, position, name, config)
      values (${ctx.t.id}, 'group', ${position++}, ${g.stageName}, ${JSON.stringify(cfg)}::text::jsonb) returning id`;
    if (g.label) {
      await tx`update teams set group_label = ${g.label} where id in (select jsonb_array_elements_text(${JSON.stringify(g.teams)}::text::jsonb)::uuid)`;
    }
    for (const r of g.rounds) rounds.push(await insertRound(tx, ctx, st.id, r, generationId, ctx.t.id, g.stageName, { name, members }));
  }
  return { rounds, bracket: undefined };
}
