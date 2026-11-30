// Result submission, confirmation, correction and voiding.
// Every operation: one transaction, tournament row locked (serializes all result changes per tournament),
// permission checked here, score validated by the engine here, standings recomputed in the same transaction.
import type { MatchScore, ScoringConfig } from '../engine/index.ts';
import { validateScore } from '../engine/index.ts';
import type { Row, Sql } from './db.ts';
import { audit, backendTx, conflict, forbidden, invalid, json, notFound, requireString, requireUuid } from './db.ts';
import { linkedParticipants, staffRole } from './access.ts';
import { validateConfig, walkoverScore, type TournamentConfig } from './config.ts';
import { recomputeStandings, type StandingsResult } from './standings.ts';
import { knockoutChampion, playedDependents, propagateFrom } from './bracket.ts';

export type Outcome = 'normal' | 'walkover' | 'abandoned';

export interface ResultInput {
  actorId: string;
  matchId: string;
  score?: MatchScore;
  outcome?: Outcome;
  walkoverWinner?: 'A' | 'B';
  /** Client-generated, unique per user action. Replaying the same key returns the original result. */
  idempotencyKey: string;
  /** matches.version the client saw; protects against two scorers overwriting each other. */
  expectedVersion: number;
  /** Required when correcting a confirmed result. */
  reason?: string;
}

export interface ResultResponse {
  resultId: string;
  status: 'confirmed' | 'submitted' | 'disputed';
  replayed: boolean;
  matchVersion: number;
  standings?: StandingsResult;
  advanced?: string[];
  champion?: string[] | null;
}

interface MatchCtx extends Row {
  id: string; tournament_id: string; status: string; version: number; bracket_code: string | null;
  stage_id: string; stage_kind: string; round_number: number;
  t_status: string; format: string; config: TournamentConfig; config_version: number; allow_player_score_submission: boolean;
}

async function lockMatch(tx: Sql, matchId: string): Promise<MatchCtx> {
  const [peek] = await tx`select tournament_id from matches where id = ${matchId}`;
  if (!peek) throw notFound('Match');
  // Lock order: tournament, then match. All result writers follow it, so they serialize without deadlocks.
  await tx`select id from tournaments where id = ${peek.tournament_id} for update`;
  const [m] = await tx`
    select m.id, m.tournament_id, m.status, m.version, m.bracket_code, r.stage_id, s.kind as stage_kind, r.number as round_number,
           t.status as t_status, t.format, t.config, t.config_version, t.allow_player_score_submission
    from matches m join rounds r on r.id = m.round_id join stages s on s.id = r.stage_id join tournaments t on t.id = m.tournament_id
    where m.id = ${matchId} for update of m`;
  const cfg = validateConfig(json(m.config));
  if (!cfg.config) throw invalid('config_invalid', 'This tournament has invalid rules; fix them before entering results.', cfg.issues);
  return { ...m, config: cfg.config } as MatchCtx;
}

function scoringFor(m: MatchCtx): ScoringConfig {
  return m.stage_kind === 'knockout' ? (m.config.knockoutScoring ?? m.config.scoring) : m.config.scoring;
}

/** Validates the request against the rules. Never trusts client-side validation. */
function normalizeScore(m: MatchCtx, input: ResultInput): { score: MatchScore; outcome: Outcome; walkoverWinner: 'A' | 'B' | null } {
  const outcome = input.outcome ?? 'normal';
  if (!['normal', 'walkover', 'abandoned'].includes(outcome)) throw invalid('bad_outcome', 'Unknown match outcome.');
  const scoring = scoringFor(m);
  if (outcome === 'walkover') {
    if (input.walkoverWinner !== 'A' && input.walkoverWinner !== 'B') throw invalid('walkover_winner', 'A walkover needs the winning side (A or B).');
    return { score: walkoverScore(m.config, scoring, input.walkoverWinner), outcome, walkoverWinner: input.walkoverWinner };
  }
  if (outcome === 'abandoned') {
    if (m.stage_kind === 'knockout') throw invalid('abandoned_knockout', 'A knockout match cannot be abandoned without a winner; record a walkover instead.');
    const s = input.score ?? { a: 0, b: 0 };
    if (![s.a, s.b].every((x) => Number.isInteger(x) && x >= 0)) throw invalid('score.not_integer', 'Scores must be whole numbers of 0 or more.');
    return { score: { a: s.a, b: s.b }, outcome, walkoverWinner: null };
  }
  const v = validateScore(scoring, input.score as MatchScore, { requireWinner: m.stage_kind === 'knockout' });
  if (!v.ok) throw invalid(v.issues[0].code, v.issues[0].message, v.issues);
  return { score: v.value, outcome, walkoverWinner: null };
}

const fingerprint = (score: unknown, outcome: string, wo: string | null) => JSON.stringify({ score: outcome === 'walkover' ? null : score, outcome, wo });

function checkInput(input: ResultInput) {
  requireUuid(input.matchId, 'matchId');
  requireString(input.idempotencyKey, 'idempotencyKey', { min: 8, max: 200 });
  if (!Number.isInteger(input.expectedVersion)) throw invalid('bad_request', 'expectedVersion is required.');
}

/** Returns the earlier response if this exact request was already processed. */
async function replay(tx: Sql, input: ResultInput): Promise<ResultResponse | null> {
  const [prev] = await tx`select r.id, r.match_id, r.status, r.score, r.outcome, r.walkover_winner, m.version
                          from match_results r join matches m on m.id = r.match_id where r.idempotency_key = ${input.idempotencyKey}`;
  if (!prev) return null;
  const same = prev.match_id === input.matchId &&
    fingerprint(json(prev.score), prev.outcome, prev.walkover_winner) ===
      fingerprint(input.outcome === 'walkover' ? null : input.score, input.outcome ?? 'normal', input.walkoverWinner ?? null);
  if (!same) throw conflict('idempotency_key_reused', 'This request key was already used for a different result.');
  const status = prev.status === 'superseded' || prev.status === 'voided' ? 'confirmed' : prev.status;
  return { resultId: prev.id, status, replayed: true, matchVersion: prev.version };
}

/**
 * Staff: enters and confirms a result (default flow).
 * Player (if the tournament allows it): submits a result for staff review; standings do not change.
 */
export async function submitResult(sql: Sql, input: ResultInput): Promise<ResultResponse> {
  checkInput(input);
  return backendTx(sql, input.actorId, async (tx) => {
    const m = await lockMatch(tx, input.matchId);
    const again = await replay(tx, input);
    if (again) return again;

    const [hasConfirmed] = await tx`select id from match_results where match_id = ${m.id} and status = 'confirmed'`;
    // Completed tournaments accept corrections (owner/admin, with a reason: checked below), never new results.
    const running = ['in_progress', 'knockout'].includes(m.t_status);
    if (!running && !(m.t_status === 'completed' && hasConfirmed)) {
      throw conflict('tournament_not_running', `Results can't be entered while the tournament is ${m.t_status}.`);
    }
    if (['cancelled'].includes(m.status)) throw conflict('match_cancelled', 'This match was cancelled.');
    if (m.version !== input.expectedVersion) {
      throw conflict('stale_version', 'This match was updated by someone else. Reload it and try again.', { currentVersion: m.version });
    }
    const sides = await tx`select side, count(*)::int as n from match_participants where match_id = ${m.id} group by side`;
    if (sides.length !== 2) throw conflict('match_not_ready', 'Both sides of this match must be known before a result can be entered.');

    const role = await staffRole(tx, m.tournament_id, input.actorId);
    const { score, outcome, walkoverWinner } = normalizeScore(m, input);

    if (!role) return playerSubmission(tx, m, input, score, outcome, walkoverWinner);
    return confirmAsStaff(tx, m, input, role, { score, outcome, walkoverWinner });
  });
}

async function playerSubmission(tx: Sql, m: MatchCtx, input: ResultInput, score: MatchScore, outcome: Outcome, wo: 'A' | 'B' | null): Promise<ResultResponse> {
  if (!m.allow_player_score_submission) throw forbidden('Only tournament staff can enter results in this tournament.');
  const mine = await linkedParticipants(tx, m.tournament_id, input.actorId);
  const [onCourt] = await tx`select side from match_participants where match_id = ${m.id}
                             and participant_id in (select jsonb_array_elements_text(${JSON.stringify(mine)}::text::jsonb)::uuid) limit 1`;
  if (!onCourt) throw forbidden('Only players in this match can submit its result.');
  if (outcome !== 'normal') throw forbidden('Only staff can record walkovers or abandoned matches.');
  const [confirmed] = await tx`select id from match_results where match_id = ${m.id} and status = 'confirmed'`;
  if (confirmed) throw conflict('already_confirmed', 'This result is already confirmed. Ask staff to correct it.');

  const side = onCourt.side as 'A' | 'B';
  // A side re-submitting replaces its own open submission.
  await tx`update match_results set status = 'superseded' where match_id = ${m.id} and submitted_side = ${side} and status in ('submitted','disputed')`;
  const [rev] = await tx`select coalesce(max(revision), 0) + 1 as n from match_results where match_id = ${m.id}`;
  const [row] = await tx`insert into match_results (match_id, revision, score, outcome, walkover_winner, status, submitted_side, config_version, idempotency_key, submitted_by)
    values (${m.id}, ${rev.n}, ${JSON.stringify(score)}::text::jsonb, ${outcome}, ${wo}, 'submitted', ${side}, ${m.config_version}, ${input.idempotencyKey}, ${input.actorId})
    returning id`;
  const [other] = await tx`select id, score from match_results where match_id = ${m.id} and submitted_side <> ${side} and status in ('submitted','disputed')`;
  let status: 'submitted' | 'disputed' = 'submitted';
  if (other && JSON.stringify(json(other.score)) !== JSON.stringify(score)) {
    status = 'disputed';
    await tx`update match_results set status = 'disputed' where id in (${row.id}, ${other.id})`;
    await tx`update matches set status = 'disputed' where id = ${m.id}`;
  } else if (other) {
    await tx`update match_results set status = 'submitted' where id = ${other.id}`;
    if (m.status === 'disputed') await tx`update matches set status = 'in_progress' where id = ${m.id}`;
  }
  const [mv] = await tx`update matches set version = version + 1 where id = ${m.id} returning version`;
  await audit(tx, { tournamentId: m.tournament_id, actor: input.actorId, action: status === 'disputed' ? 'result.dispute' : 'result.submit', entity: 'match', entityId: m.id, after: { score, side } });
  return { resultId: row.id, status, replayed: false, matchVersion: mv.version };
}

async function confirmAsStaff(
  tx: Sql,
  m: MatchCtx,
  input: ResultInput,
  role: string,
  v: { score: MatchScore; outcome: Outcome; walkoverWinner: 'A' | 'B' | null },
  fromSubmission?: string,
): Promise<ResultResponse> {
  const [prev] = await tx`select * from match_results where match_id = ${m.id} and status = 'confirmed'`;
  if (prev) {
    if (role !== 'owner' && role !== 'admin') throw forbidden('Only the owner or an admin can correct a confirmed result.');
    if (!input.reason || !input.reason.trim()) throw invalid('reason_required', 'A reason is required to correct a confirmed result.');
    const played = await playedDependents(tx, m.id);
    if (played.length) throw conflict('downstream_played', 'A later bracket match already has a result. Void that result first.', { matches: played });
    await tx`update match_results set status = 'superseded' where id = ${prev.id}`;
  }
  // Open player submissions are closed by the staff decision.
  await tx`update match_results set status = 'superseded', reviewed_by = ${input.actorId}, reviewed_at = now()
           where match_id = ${m.id} and status in ('submitted','disputed') and id is distinct from ${fromSubmission ?? null}::uuid`;
  let resultId: string;
  if (fromSubmission) {
    const [row] = await tx`update match_results set status = 'confirmed', confirmed_by = ${input.actorId}, reviewed_by = ${input.actorId}, reviewed_at = now()
                           where id = ${fromSubmission} returning id`;
    resultId = row.id;
  } else {
    const [rev] = await tx`select coalesce(max(revision), 0) + 1 as n from match_results where match_id = ${m.id}`;
    const [row] = await tx`insert into match_results (match_id, revision, score, outcome, walkover_winner, status, reason, config_version, idempotency_key, submitted_by, confirmed_by)
      values (${m.id}, ${rev.n}, ${JSON.stringify(v.score)}::text::jsonb, ${v.outcome}, ${v.walkoverWinner}, 'confirmed', ${input.reason ?? null}, ${m.config_version},
              ${input.idempotencyKey}, ${input.actorId}, ${input.actorId})
      returning id`;
    resultId = row.id;
  }
  const newStatus = v.outcome === 'abandoned' ? 'abandoned' : 'completed';
  const [mv] = await tx`update matches set status = ${newStatus}, version = version + 1 where id = ${m.id} returning version`;
  await tx`update tournaments set results_version = results_version + 1 where id = ${m.tournament_id}`;
  const advanced = m.stage_kind === 'knockout' ? await propagateFrom(tx, m.id) : [];
  const standings = await recomputeStandings(tx, m.tournament_id, m.stage_id);
  const champion = m.stage_kind === 'knockout' ? await knockoutChampion(tx, m.stage_id) : undefined;
  if (champion) await completeIfDone(tx, m.tournament_id, m.stage_id);
  await audit(tx, {
    tournamentId: m.tournament_id, actor: input.actorId, action: prev ? 'result.correct' : 'result.confirm', entity: 'match', entityId: m.id,
    before: prev ? { score: json(prev.score), outcome: prev.outcome } : undefined, after: { score: v.score, outcome: v.outcome }, reason: input.reason ?? null,
  });
  return { resultId, status: 'confirmed', replayed: false, matchVersion: mv.version, standings, advanced, champion };
}

async function completeIfDone(tx: Sql, tournamentId: string, stageId: string) {
  const [open] = await tx`select count(*)::int as n from matches m join rounds r on r.id = m.round_id
                          where r.stage_id = ${stageId} and m.status not in ('completed','cancelled')`;
  if (open.n === 0) await tx`update tournaments set status = 'completed' where id = ${tournamentId}`;
}

/** Staff accepts a player's submission as the official result. */
export async function confirmSubmission(sql: Sql, input: { actorId: string; resultId: string; expectedVersion: number }): Promise<ResultResponse> {
  requireUuid(input.resultId, 'resultId');
  return backendTx(sql, input.actorId, async (tx) => {
    const [r] = await tx`select id, match_id, status, score, outcome, walkover_winner from match_results where id = ${input.resultId}`;
    if (!r) throw notFound('Submission');
    const m = await lockMatch(tx, r.match_id);
    const role = await staffRole(tx, m.tournament_id, input.actorId);
    if (!role) throw forbidden('Only tournament staff can confirm results.');
    const [fresh] = await tx`select status from match_results where id = ${r.id}`;
    if (fresh.status === 'confirmed') return { resultId: r.id, status: 'confirmed', replayed: true, matchVersion: m.version };
    if (!['submitted', 'disputed'].includes(fresh.status)) throw conflict('not_pending', `This submission is ${fresh.status} and can no longer be confirmed.`);
    if (m.version !== input.expectedVersion) throw conflict('stale_version', 'This match was updated by someone else. Reload it and try again.', { currentVersion: m.version });
    // Re-validate under the current rules: a submission is never trusted just because it was stored.
    const v = normalizeScore(m, { actorId: input.actorId, matchId: m.id, score: json(r.score), outcome: r.outcome, walkoverWinner: r.walkover_winner, idempotencyKey: 'n/a-confirm', expectedVersion: m.version });
    return confirmAsStaff(tx, m, { actorId: input.actorId, matchId: m.id, idempotencyKey: `confirm:${r.id}`, expectedVersion: m.version }, role, v, r.id);
  });
}

/** Staff rejects a submission (e.g. wrong score). The match goes back to waiting for a result. */
export async function rejectSubmission(sql: Sql, input: { actorId: string; resultId: string; reason: string }) {
  requireUuid(input.resultId, 'resultId');
  const reason = requireString(input.reason, 'reason');
  return backendTx(sql, input.actorId, async (tx) => {
    const [r] = await tx`select id, match_id, status from match_results where id = ${input.resultId}`;
    if (!r) throw notFound('Submission');
    const m = await lockMatch(tx, r.match_id);
    if (!(await staffRole(tx, m.tournament_id, input.actorId))) throw forbidden('Only tournament staff can reject submissions.');
    if (!['submitted', 'disputed'].includes(r.status)) throw conflict('not_pending', `This submission is ${r.status}.`);
    await tx`update match_results set status = 'voided', reason = ${reason}, reviewed_by = ${input.actorId}, reviewed_at = now() where id = ${r.id}`;
    const [open] = await tx`select count(*)::int as n from match_results where match_id = ${m.id} and status in ('submitted','disputed')`;
    if (open.n <= 1) await tx`update match_results set status = 'submitted' where match_id = ${m.id} and status = 'disputed'`;
    await tx`update matches set status = case when status = 'disputed' then 'in_progress' else status end, version = version + 1 where id = ${m.id}`;
    await audit(tx, { tournamentId: m.tournament_id, actor: input.actorId, action: 'result.reject', entity: 'match', entityId: m.id, reason });
    return { ok: true };
  });
}

/** Admin voids a confirmed result (e.g. entered on the wrong match). Standings and the bracket are rolled back. */
export async function voidResult(sql: Sql, input: { actorId: string; matchId: string; reason: string; expectedVersion: number }) {
  requireUuid(input.matchId, 'matchId');
  const reason = requireString(input.reason, 'reason');
  return backendTx(sql, input.actorId, async (tx) => {
    const m = await lockMatch(tx, input.matchId);
    const role = await staffRole(tx, m.tournament_id, input.actorId);
    if (role !== 'owner' && role !== 'admin') throw forbidden('Only the owner or an admin can void a result.');
    if (m.version !== input.expectedVersion) throw conflict('stale_version', 'This match was updated by someone else. Reload it and try again.', { currentVersion: m.version });
    const [prev] = await tx`select id, score from match_results where match_id = ${m.id} and status = 'confirmed'`;
    if (!prev) throw conflict('no_result', 'This match has no confirmed result.');
    const played = await playedDependents(tx, m.id);
    if (played.length) throw conflict('downstream_played', 'A later bracket match already has a result. Void that result first.', { matches: played });
    await tx`update match_results set status = 'voided', reason = ${reason}, reviewed_by = ${input.actorId}, reviewed_at = now() where id = ${prev.id}`;
    const [mv] = await tx`update matches set status = 'scheduled', version = version + 1 where id = ${m.id} returning version`;
    await tx`update tournaments set results_version = results_version + 1,
             status = case when status = 'completed' then 'knockout' else status end where id = ${m.tournament_id}`;
    const advanced = m.stage_kind === 'knockout' ? await propagateFrom(tx, m.id) : [];
    const standings = await recomputeStandings(tx, m.tournament_id, m.stage_id);
    await audit(tx, { tournamentId: m.tournament_id, actor: input.actorId, action: 'result.void', entity: 'match', entityId: m.id, before: { score: json(prev.score) }, reason });
    return { matchVersion: mv.version, standings, advanced };
  });
}
