import type { CreditPolicy, SchedMatch, SubMethod, Issue } from '../engine/index.ts';
import { applySubstitution, nextFromWaitlist, warn } from '../engine/index.ts';
import type { Sql } from './db.ts';
import { audit, backendTx, conflict, invalid, json, notFound, requireString, requireUuid } from './db.ts';
import { requireAdmin } from './access.ts';
import { validateConfig } from './config.ts';
import { latestStandings, recomputeStandings } from './standings.ts';

export interface SubstitutionInput {
  actorId: string;
  tournamentId: string;
  outParticipantId: string;
  /** Required for manual/temporary; chosen by the backend for automatic methods. */
  inParticipantId?: string;
  method: SubMethod;
  policy: CreditPolicy;
  /** Stage the rounds refer to; defaults to the latest stage. */
  stageId?: string;
  fromRound: number;
  toRound?: number;
  reason: string;
  teamEligibility?: 'preserve' | 'reset';
  idempotencyKey: string;
}

export interface SubstitutionResponse {
  substitutionId: string;
  inParticipantId: string;
  affectedMatches: string[];
  warnings: Issue[];
  replayed: boolean;
}

const ACTIVE = ['registered', 'checked_in', 'substitute'];

export async function substitute(sql: Sql, input: SubstitutionInput): Promise<SubstitutionResponse> {
  requireUuid(input.tournamentId, 'tournamentId');
  requireUuid(input.outParticipantId, 'outParticipantId');
  if (input.inParticipantId !== undefined) requireUuid(input.inParticipantId, 'inParticipantId');
  const reason = requireString(input.reason, 'reason');
  requireString(input.idempotencyKey, 'idempotencyKey', { min: 8, max: 200 });
  if (!Number.isInteger(input.fromRound) || input.fromRound < 1) throw invalid('bad_request', 'fromRound must be 1 or more.');

  return backendTx(sql, input.actorId, async (tx) => {
    await requireAdmin(tx, input.tournamentId, input.actorId);
    const [t] = await tx`select status, config from tournaments where id = ${input.tournamentId} for update`;
    const [prev] = await tx`select id, in_participant_id from substitutions where idempotency_key = ${input.idempotencyKey}`;
    if (prev) return { substitutionId: prev.id, inParticipantId: prev.in_participant_id, affectedMatches: [], warnings: [], replayed: true };
    if (['completed', 'cancelled'].includes(t.status)) throw conflict('tournament_closed', `The tournament is ${t.status}.`);
    const cfg = validateConfig(json(t.config));
    if (!cfg.config) throw invalid('config_invalid', 'Tournament rules are invalid.', cfg.issues);

    const [outP] = await tx`select id, status from tournament_participants where id = ${input.outParticipantId} and tournament_id = ${input.tournamentId}`;
    if (!outP) throw notFound('Player to replace');

    const stageId = input.stageId ?? (await tx`select id from stages where tournament_id = ${input.tournamentId} order by position desc limit 1`)[0]?.id;
    if (!stageId) throw conflict('no_schedule', 'There is no schedule yet; change the registration list instead.');
    const [stage] = await tx`select id, kind from stages where id = ${stageId} and tournament_id = ${input.tournamentId}`;
    if (!stage) throw notFound('Stage');

    // ---- pick the substitute ----
    let inId = input.inParticipantId;
    if (input.method === 'automatic_waitlist') {
      const wl = await tx`select id, waitlist_position from tournament_participants where tournament_id = ${input.tournamentId} and status = 'waitlisted'`;
      inId = nextFromWaitlist(wl.map((w) => ({ player: w.id, position: w.waitlist_position, available: true }))) ?? undefined;
      if (!inId) throw conflict('waitlist_empty', 'Nobody is on the waitlist.');
    } else if (input.method === 'automatic_ranking') {
      const [q] = await tx`select id from stages where tournament_id = ${input.tournamentId} and kind in ('qualifying','group') order by position desc limit 1`;
      const st = q ? await latestStandings(tx, q.id) : null;
      if (!st) throw conflict('no_standings', 'There are no standings yet to pick the next eligible player from.');
      // Already playing in this stage (from the substitution round on), inactive, or the player leaving: not eligible.
      const busy = await tx`select distinct mp.participant_id from match_participants mp join matches m on m.id = mp.match_id
                            join rounds r on r.id = m.round_id where r.stage_id = ${stageId} and r.number >= ${input.fromRound}`;
      const inactive = await tx`select id from tournament_participants where tournament_id = ${input.tournamentId} and status not in ('registered','checked_in','substitute')`;
      const excluded = new Set<string>([input.outParticipantId, ...busy.map((b) => b.participant_id), ...inactive.map((i) => i.id)]);
      inId = st.find((s) => !excluded.has(s.competitor))?.competitor;
      if (!inId) throw conflict('no_eligible', 'No eligible player is left in the ranking.');
    }
    if (!inId) throw invalid('substitute_required', 'Choose the substitute player.');
    const [inP] = await tx`select id, status from tournament_participants where id = ${inId} and tournament_id = ${input.tournamentId}`;
    if (!inP) throw invalid('substitute_not_registered', 'The substitute must be registered in this tournament (add them to the waitlist first).');
    if (!['waitlisted', ...ACTIVE].includes(inP.status)) throw conflict('substitute_inactive', `The substitute is ${inP.status}.`);

    // ---- engine: compute the change on this stage's schedule ----
    const ms = await tx`
      select m.id, r.number as round, m.status,
        (select json_agg(json_build_object('p', mp.participant_id, 's', mp.side)) from match_participants mp where mp.match_id = m.id) as players
      from matches m join rounds r on r.id = m.round_id where r.stage_id = ${stageId}`;
    const sched: SchedMatch[] = ms.map((m) => {
      const ps = json<{ p: string; s: string }[]>(m.players) ?? [];
      const status = m.status === 'ready' || m.status === 'delayed' ? 'scheduled' : m.status === 'abandoned' ? 'completed' : m.status;
      return { id: m.id, round: m.round, status, sideA: ps.filter((x) => x.s === 'A').map((x) => x.p), sideB: ps.filter((x) => x.s === 'B').map((x) => x.p) };
    });
    const sub = {
      id: 'pending', out: input.outParticipantId, in: inId, method: input.method, policy: input.policy,
      fromRound: input.fromRound, toRound: input.toRound, reason, at: new Date().toISOString(), by: input.actorId,
    };
    const r = applySubstitution(sched, sub, cfg.config.substitutions);
    if (!r.ok) throw conflict(r.issues[0].code, r.issues[0].message, r.issues);
    const warnings = [...r.warnings];

    // ---- persist ----
    const roundOf = new Map(ms.map((m) => [m.id, m.round as number]));
    const affectedRounds = [...new Set(r.value.affected.map((id) => roundOf.get(id)!))];
    for (const round of affectedRounds) {
      const [rd] = await tx`select id from rounds where stage_id = ${stageId} and number = ${round}`;
      // the substitute was resting: they now play
      await tx`delete from round_byes where round_id = ${rd.id} and participant_id = ${inId}`;
    }
    const credited = input.policy === 'credit_original' ? input.outParticipantId : inId;
    for (const matchId of r.value.affected) {
      await tx`update match_participants set participant_id = ${inId}, credited_participant_id = ${credited}
               where match_id = ${matchId} and participant_id = ${input.outParticipantId}`;
      await tx`update matches set version = version + 1 where id = ${matchId}`;
    }
    for (const round of affectedRounds) {
      const [rd] = await tx`select id from rounds where stage_id = ${stageId} and number = ${round}`;
      await tx`insert into round_byes (round_id, tournament_id, participant_id, reason) values (${rd.id}, ${input.tournamentId}, ${input.outParticipantId}, 'unavailable')
               on conflict (round_id, participant_id) do update set reason = 'unavailable'`;
    }
    // rests the leaving player had in the window are no longer rests
    await tx`update round_byes b set reason = 'unavailable' from rounds r
             where b.round_id = r.id and r.stage_id = ${stageId} and b.participant_id = ${input.outParticipantId}
               and r.number >= ${input.fromRound} and (${input.toRound ?? null}::int is null or r.number <= ${input.toRound ?? null}::int)`;

    if (inP.status === 'waitlisted') {
      await tx`update tournament_participants set status = 'substitute', waitlist_position = null where id = ${inId}`;
    }
    if (input.method !== 'temporary') {
      await tx`update tournament_participants set status = 'withdrawn' where id = ${input.outParticipantId}`;
    }
    // fixed teams: membership follows the substitution
    const [membership] = await tx`select team_id from team_members where participant_id = ${input.outParticipantId} and left_at is null`;
    if (membership && input.method !== 'temporary') {
      await tx`update team_members set left_at = now() where team_id = ${membership.team_id} and participant_id = ${input.outParticipantId}`;
      await tx`insert into team_members (tournament_id, team_id, participant_id) values (${input.tournamentId}, ${membership.team_id}, ${inId})`;
    }

    const [row] = await tx`insert into substitutions (tournament_id, out_participant_id, in_participant_id, method, credit_policy, team_id,
        from_round, to_round, reason, created_by, idempotency_key, team_eligibility)
      values (${input.tournamentId}, ${input.outParticipantId}, ${inId}, ${input.method}, ${input.policy}, ${membership?.team_id ?? null},
        ${input.fromRound}, ${input.toRound ?? null}, ${reason}, ${input.actorId}, ${input.idempotencyKey}, ${input.teamEligibility ?? 'preserve'})
      returning id`;

    // ---- consequences the organizer must see ----
    const ko = cfg.config.knockout;
    const [qual] = await tx`select id from stages where tournament_id = ${input.tournamentId} and kind in ('qualifying','group') order by position desc limit 1`;
    if (ko && qual && stage.kind !== 'knockout') {
      const before = (await latestStandings(tx, qual.id)) ?? [];
      const after = await recomputeStandings(tx, input.tournamentId, qual.id);
      // Withdrawn/removed players cannot qualify, so they are skipped when counting the top N.
      const inactive = new Set((await tx`select id from tournament_participants where tournament_id = ${input.tournamentId}
                                          and status in ('withdrawn','removed')`).map((x) => x.id as string));
      const top = (s: { competitor: string }[], skip: Set<string>) =>
        new Set(s.filter((x) => !skip.has(x.competitor)).slice(0, ko.qualifiers).map((x) => x.competitor));
      const wasInactive = new Set([...inactive].filter((id) => id !== input.outParticipantId || input.method === 'temporary'));
      const b = top(before, wasInactive);
      const a = top(after.standings, inactive);
      const changed = [...a].filter((x) => !b.has(x)).concat([...b].filter((x) => !a.has(x)));
      if (changed.length) warnings.push(warn('sub.qualification_changed', `This substitution changes who is in the top ${ko.qualifiers}.`, 'Review the qualification list before building the knockout.'));
    }
    if (stage.kind === 'knockout') {
      warnings.push(warn('sub.knockout_entrant', 'A knockout entrant changed. The bracket keeps its seeding; the substitute plays in the original player’s place.'));
    }
    await audit(tx, {
      tournamentId: input.tournamentId, actor: input.actorId, action: 'substitution.apply', entity: 'substitution', entityId: row.id,
      after: { out: input.outParticipantId, in: inId, method: input.method, policy: input.policy, fromRound: input.fromRound, toRound: input.toRound ?? null, affected: r.value.affected },
      reason,
    });
    return { substitutionId: row.id, inParticipantId: inId, affectedMatches: r.value.affected, warnings, replayed: false };
  });
}
