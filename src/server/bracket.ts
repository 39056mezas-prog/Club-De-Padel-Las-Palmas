import { buildBracket, ENGINE_VERSION } from '../engine/index.ts';
import type { Sql } from './db.ts';
import { audit, backendTx, conflict, invalid, json } from './db.ts';
import { requireAdmin } from './access.ts';

export interface Entrant {
  /** Players on court for this entrant (2 for doubles). */
  participants: string[];
  /** Set for fixed-team formats. */
  teamId?: string;
}

/**
 * Persists a single-elimination knockout. Entrants are in seed order (index 0 = seed 1).
 * Byes are resolved immediately (no phantom matches are stored); later matches are wired with
 * bracket_links so confirmed results advance winners (and semifinal losers to a third-place match).
 */
export async function createKnockout(
  sql: Sql,
  input: { actorId: string; tournamentId: string; entrants: Entrant[]; thirdPlace: boolean; name?: string },
): Promise<{ stageId: string; matches: Record<string, string> }> {
  return backendTx(sql, input.actorId, async (tx) => {
    await requireAdmin(tx, input.tournamentId, input.actorId);
    const [t] = await tx`select status from tournaments where id = ${input.tournamentId} for update`;
    if (!['in_progress', 'knockout'].includes(t.status)) {
      throw conflict('tournament_not_running', `A knockout can only be created while the tournament is running (status: ${t.status}).`);
    }
    return insertKnockout(tx, input);
  });
}

/**
 * Writes a knockout stage inside the caller's transaction (caller has checked permissions and status
 * and holds the tournament row lock). Used by createKnockout and by fixed-team schedule generation.
 */
export async function insertKnockout(
  tx: Sql,
  input: { actorId: string; tournamentId: string; entrants: Entrant[]; thirdPlace: boolean; name?: string; generationId?: string },
): Promise<{ stageId: string; matches: Record<string, string> }> {
  {
    // validate entrants against the database
    const all = input.entrants.flatMap((e) => e.participants);
    if (new Set(all).size !== all.length) throw invalid('duplicate_entrant', 'A player appears in two knockout entrants.');
    if (input.entrants.some((e) => e.participants.length < 1)) throw invalid('empty_entrant', 'Every entrant needs players.');
    const rows = await tx`select id, status from tournament_participants
                          where tournament_id = ${input.tournamentId} and id in (select jsonb_array_elements_text(${JSON.stringify(all)}::text::jsonb)::uuid)`;
    if (rows.length !== all.length) throw invalid('unknown_participant', 'Some players are not registered in this tournament.');
    const inactive = rows.filter((r) => ['withdrawn', 'removed', 'waitlisted', 'invited'].includes(r.status));
    if (inactive.length) throw invalid('inactive_participant', 'Withdrawn or waitlisted players cannot enter the knockout; substitute them first.', inactive.map((r) => r.id));

    const keys = input.entrants.map((e) => e.teamId ?? e.participants.join('+'));
    const built = buildBracket(keys, { thirdPlace: input.thirdPlace });
    if (!built.ok) throw invalid(built.issues[0].code, built.issues[0].message, built.issues);
    const byKey = new Map(keys.map((k, i) => [k, input.entrants[i]]));
    const bracket = built.value;

    const [pos] = await tx`select coalesce(max(position), 0) + 1 as p from stages where tournament_id = ${input.tournamentId}`;
    const [stage] = await tx`insert into stages (tournament_id, kind, position, name, config)
      values (${input.tournamentId}, 'knockout', ${pos.p}, ${input.name ?? 'Knockout'}, ${JSON.stringify({ size: bracket.size, thirdPlace: bracket.thirdPlace })}::text::jsonb)
      returning id`;
    const roundIds: string[] = [];
    const roundsCount = Math.log2(bracket.size);
    for (let r = 0; r < roundsCount; r++) {
      const [row] = await tx`insert into rounds (tournament_id, stage_id, number, status, generator_version, generation_id)
        values (${input.tournamentId}, ${stage.id}, ${r + 1}, 'published', ${ENGINE_VERSION}, ${input.generationId ?? null}::uuid) returning id`;
      roundIds.push(row.id);
    }
    const dbId: Record<string, string> = {};
    const byeWinner = new Map(bracket.matches.filter((m) => m.bye).map((m) => [m.id, m.winner!]));
    for (const m of bracket.matches.slice().sort((a, b) => a.roundIndex - b.roundIndex)) {
      if (m.bye) continue;
      const [row] = await tx`insert into matches (tournament_id, round_id, bracket_code, status)
        values (${input.tournamentId}, ${roundIds[m.roundIndex]}, ${m.id}, 'scheduled') returning id`;
      dbId[m.id] = row.id;
      for (const [side, src] of [['A', m.a], ['B', m.b]] as const) {
        let resolved: string | null = null;
        if (src.kind === 'entrant') resolved = src.entrant;
        else if (byeWinner.has(src.of)) resolved = src.kind === 'winner' ? byeWinner.get(src.of)! : null;
        const ent = resolved ? byKey.get(resolved)! : null;
        await tx`insert into match_sides (match_id, side, team_id) values (${row.id}, ${side}, ${ent?.teamId ?? null})`;
        if (ent) {
          for (const p of ent.participants) {
            await tx`insert into match_participants (match_id, round_id, tournament_id, side, participant_id, credited_participant_id)
              values (${row.id}, ${roundIds[m.roundIndex]}, ${input.tournamentId}, ${side}, ${p}, ${p})`;
          }
        } else if (src.kind !== 'entrant') {
          await tx`insert into bracket_links (match_id, side, source_match_id, take) values (${row.id}, ${side}, ${dbId[src.of]}, ${src.kind})`;
        }
      }
      await refreshReadiness(tx, row.id);
    }
    await tx`update tournaments set status = 'knockout' where id = ${input.tournamentId}`;
    await audit(tx, { tournamentId: input.tournamentId, actor: input.actorId, action: 'knockout.create', entity: 'stage', entityId: stage.id, after: { entrants: input.entrants, thirdPlace: input.thirdPlace } });
    return { stageId: stage.id, matches: dbId };
  }
}

async function refreshReadiness(tx: Sql, matchId: string) {
  const [c] = await tx`select count(distinct side)::int as sides from match_participants where match_id = ${matchId}`;
  await tx`update matches set status = ${c.sides === 2 ? 'ready' : 'scheduled'} where id = ${matchId} and status in ('scheduled','ready')`;
}

/** Winner side of a match from its confirmed result, or null if it has none. */
export async function confirmedWinnerSide(tx: Sql, matchId: string): Promise<'A' | 'B' | null> {
  const [r] = await tx`select score, outcome, walkover_winner from match_results where match_id = ${matchId} and status = 'confirmed'`;
  if (!r) return null;
  if (r.outcome === 'walkover') return r.walkover_winner;
  const s = json(r.score);
  return s.a > s.b ? 'A' : s.b > s.a ? 'B' : null;
}

/**
 * Re-fills every match fed by `sourceMatchId` from its current confirmed result (or clears the slot
 * if the result was voided). Callers have already refused the change if a fed match has a result.
 */
export async function propagateFrom(tx: Sql, sourceMatchId: string): Promise<string[]> {
  const links = await tx`select bl.match_id, bl.side, bl.take, m.round_id, m.tournament_id, m.status
                         from bracket_links bl join matches m on m.id = bl.match_id where bl.source_match_id = ${sourceMatchId}`;
  const winner = await confirmedWinnerSide(tx, sourceMatchId);
  const changed: string[] = [];
  for (const l of links) {
    if (l.status === 'completed') throw conflict('downstream_played', 'A later bracket match already has a result.');
    await tx`delete from match_participants where match_id = ${l.match_id} and side = ${l.side}`;
    let team: string | null = null;
    if (winner) {
      const fromSide = l.take === 'winner' ? winner : winner === 'A' ? 'B' : 'A';
      const ps = await tx`select participant_id from match_participants where match_id = ${sourceMatchId} and side = ${fromSide}`;
      for (const p of ps) {
        await tx`insert into match_participants (match_id, round_id, tournament_id, side, participant_id, credited_participant_id)
                 values (${l.match_id}, ${l.round_id}, ${l.tournament_id}, ${l.side}, ${p.participant_id}, ${p.participant_id})`;
      }
      const [s] = await tx`select team_id from match_sides where match_id = ${sourceMatchId} and side = ${fromSide}`;
      team = s?.team_id ?? null;
    }
    await tx`update match_sides set team_id = ${team} where match_id = ${l.match_id} and side = ${l.side}`;
    await tx`update matches set version = version + 1 where id = ${l.match_id}`;
    await refreshReadiness(tx, l.match_id);
    changed.push(l.match_id);
  }
  return changed;
}

/** Matches fed by this one that already have a confirmed result (a correction would invalidate them). */
export async function playedDependents(tx: Sql, matchId: string): Promise<string[]> {
  const rows = await tx`select bl.match_id from bracket_links bl
                        join match_results r on r.match_id = bl.match_id and r.status = 'confirmed'
                        where bl.source_match_id = ${matchId}`;
  return rows.map((r) => r.match_id);
}

/** Champion entrant (participant ids) once the final has a confirmed result. */
export async function knockoutChampion(tx: Sql, stageId: string): Promise<string[] | null> {
  const [f] = await tx`select m.id from matches m join rounds r on r.id = m.round_id where r.stage_id = ${stageId} and m.bracket_code = 'F'`;
  if (!f) return null;
  const side = await confirmedWinnerSide(tx, f.id);
  if (!side) return null;
  const ps = await tx`select participant_id from match_participants where match_id = ${f.id} and side = ${side} order by participant_id`;
  return ps.map((p) => p.participant_id);
}
