import type { ConfirmedMatch, Standing, Substitution, Issue } from '../engine/index.ts';
import { computeStandings, creditResolver, DEFAULT_AMERICANO_RANKING, DEFAULT_TEAM_RANKING, ENGINE_VERSION } from '../engine/index.ts';
import type { Sql } from './db.ts';
import { json } from './db.ts';
import { TEAM_FORMATS, type TournamentConfig } from './config.ts';

export interface StandingsResult {
  snapshotId: string;
  standings: Standing[];
  warnings: Issue[];
  configVersion: number;
  resultsVersion: number;
}

/** Loads a stage's confirmed results in the shape the engine expects. Abandoned matches never count. */
export async function loadConfirmedMatches(tx: Sql, stageId: string, team: boolean): Promise<ConfirmedMatch[]> {
  const rows = await tx`
    select m.id, r.number as round, s.kind as stage_kind, mr.score, mr.outcome, mr.walkover_winner,
      (select json_agg(json_build_object('p', mp.participant_id, 's', mp.side) order by mp.participant_id)
         from match_participants mp where mp.match_id = m.id) as players,
      (select json_agg(json_build_object('t', ms.team_id, 's', ms.side)) from match_sides ms where ms.match_id = m.id) as sides
    from matches m
    join rounds r on r.id = m.round_id
    join stages s on s.id = r.stage_id
    join match_results mr on mr.match_id = m.id and mr.status = 'confirmed'
    where r.stage_id = ${stageId} and mr.outcome <> 'abandoned'
    order by r.number, m.id`;
  return rows.map((r) => {
    const players = json<{ p: string; s: 'A' | 'B' }[]>(r.players) ?? [];
    const sides = json<{ t: string | null; s: 'A' | 'B' }[]>(r.sides) ?? [];
    const side = (s: 'A' | 'B') =>
      team ? sides.filter((x) => x.s === s && x.t).map((x) => x.t!) : players.filter((x) => x.s === s).map((x) => x.p);
    return {
      id: r.id,
      round: r.round,
      stage: r.stage_kind === 'knockout' ? 'knockout' : 'qualifying',
      sideA: side('A'),
      sideB: side('B'),
      score: json(r.score),
      outcome: r.outcome,
      walkoverWinner: r.walkover_winner ?? undefined,
    } satisfies ConfirmedMatch;
  });
}

export async function loadSubstitutions(tx: Sql, tournamentId: string): Promise<Substitution[]> {
  const rows = await tx`select * from substitutions where tournament_id = ${tournamentId} order by created_at`;
  return rows.map((s) => ({
    id: s.id, out: s.out_participant_id, in: s.in_participant_id, method: s.method, policy: s.credit_policy,
    fromRound: s.from_round, toRound: s.to_round ?? undefined, reason: s.reason, at: String(s.created_at), by: s.created_by,
  }));
}

/**
 * Recomputes a stage's standings from confirmed results only, with the tournament's current rules,
 * and stores a snapshot (rows + rules version + engine version + results version).
 * Must be called inside the same transaction that changed the results.
 */
export async function recomputeStandings(tx: Sql, tournamentId: string, stageId: string): Promise<StandingsResult> {
  const [t] = await tx`select format, config, config_version, results_version from tournaments where id = ${tournamentId}`;
  const cfg = json<TournamentConfig>(t.config);
  const team = TEAM_FORMATS.has(t.format);
  const matches = await loadConfirmedMatches(tx, stageId, team);

  let competitors: string[];
  if (team) {
    const [stage] = await tx`select config from stages where id = ${stageId}`;
    const group = json(stage.config)?.group ?? null;
    const teams = group
      ? await tx`select id from teams where tournament_id = ${tournamentId} and group_label = ${group}`
      : await tx`select distinct ms.team_id as id from match_sides ms join matches m on m.id = ms.match_id
                 join rounds r on r.id = m.round_id where r.stage_id = ${stageId} and ms.team_id is not null`;
    competitors = teams.map((x) => x.id);
  } else {
    const ps = await tx`select id from tournament_participants where tournament_id = ${tournamentId}
                        and status in ('registered','checked_in','substitute','withdrawn')`;
    competitors = ps.map((x) => x.id);
  }
  // A rest only counts once its round is finished (every match in it completed or abandoned);
  // otherwise players would be credited for rounds that haven't been played yet.
  const restRows = await tx`select b.participant_id, count(*)::int as n from round_byes b join rounds r on r.id = b.round_id
                            where r.stage_id = ${stageId} and b.reason = 'rest'
                              and not exists (select 1 from matches m where m.round_id = r.id and m.status not in ('completed','abandoned','cancelled'))
                            group by 1`;
  const rests = new Map(restRows.map((r) => [r.participant_id as string, r.n as number]));
  const [stage] = await tx`select kind from stages where id = ${stageId}`;
  const credit = !team && stage.kind !== 'knockout' ? creditResolver(await loadSubstitutions(tx, tournamentId)) : undefined;
  const rules = cfg.ranking ?? (team ? DEFAULT_TEAM_RANKING : DEFAULT_AMERICANO_RANKING);
  const { standings, warnings } = computeStandings(rules, { competitors, matches, credit, rests });

  const [snap] = await tx`
    insert into standings_snapshots (tournament_id, stage_id, config_version, engine_version, results_version, rows, warnings)
    values (${tournamentId}, ${stageId}, ${t.config_version}, ${ENGINE_VERSION}, ${t.results_version},
            ${JSON.stringify(standings)}::text::jsonb, ${JSON.stringify(warnings)}::text::jsonb)
    returning id`;
  return { snapshotId: snap.id, standings, warnings, configVersion: t.config_version, resultsVersion: t.results_version };
}

/** Latest official standings for a stage (what the leaderboard shows). */
export async function latestStandings(tx: Sql, stageId: string): Promise<Standing[] | null> {
  const [s] = await tx`select rows from standings_snapshots where stage_id = ${stageId} order by seq desc limit 1`;
  return s ? json<Standing[]>(s.rows) : null;
}
