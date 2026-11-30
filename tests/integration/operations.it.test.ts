import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import {
  submitResult, substitute, createKnockout, updateTournamentConfig, latestStandings, handleRequest, ServiceError, defaultConfig, json, type Sql,
} from '../../src/server/index.ts';
import { computeStandings, formKnockoutPairs } from '../../src/engine/index.ts';
import { loadConfirmedMatches } from '../../src/server/standings.ts';
import { key, makeDb, seedAmericano, sidesOf, version, type Seeded, type TestDb } from './fixtures.ts';

let db: TestDb;
let sql: Sql;
beforeAll(async () => { db = await makeDb(); sql = db.sql; });
afterAll(async () => { await db.drop(); });

async function expectError(p: Promise<unknown>, code: string) {
  try { await p; } catch (e) {
    expect(e).toBeInstanceOf(ServiceError);
    expect((e as ServiceError).code).toBe(code);
    return e as ServiceError;
  }
  throw new Error(`expected error ${code}, but it succeeded`);
}
/** Plays every match of a round: side A wins 15-9. */
async function playRound(s: Seeded, round: number, scoreA = 15) {
  for (const m of s.matches[round]) {
    await submitResult(sql, { actorId: s.owner, matchId: m, score: { a: scoreA, b: 24 - scoreA }, idempotencyKey: key(), expectedVersion: await version(sql, m) });
  }
}
async function pointsByLabel(s: Seeded) {
  const st = await latestStandings(sql, s.stageId);
  return Object.fromEntries((st ?? []).map((r) => [s.label[r.competitor], r]));
}
/** The label of a player who is on court in `round`. */
async function someoneIn(s: Seeded, round: number) {
  return (await sidesOf(sql, s, s.matches[round][0])).A[0];
}

describe('substitutions', () => {
  test('withdrawal halfway (12 players, 3 courts): future matches swapped, played ones untouched, audit kept', async () => {
    const s = await seedAmericano(sql, { players: 12, courts: 3, rounds: 6, waitlist: 1 });
    await playRound(s, 1); await playRound(s, 2); await playRound(s, 3);
    const out = await someoneIn(s, 1);
    const sub = s.p['P13']; // waitlisted
    const playedBefore = await sql`select match_id, participant_id from match_participants mp join matches m on m.id = mp.match_id where m.status = 'completed' order by 1, 2`;
    const res = await substitute(sql, {
      actorId: s.owner, tournamentId: s.tournamentId, outParticipantId: s.p[out], method: 'automatic_waitlist', policy: 'keep_with_original',
      fromRound: 4, reason: 'injured wrist', idempotencyKey: key(),
    });
    expect(res.inParticipantId).toBe(sub);
    expect(res.affectedMatches.length).toBe(3); // with 12 players on 3 courts everyone plays every round
    const playedAfter = await sql`select match_id, participant_id from match_participants mp join matches m on m.id = mp.match_id where m.status = 'completed' order by 1, 2`;
    expect(playedAfter).toEqual(playedBefore);
    for (const r of [4, 5, 6]) {
      const ids = await sql`select participant_id from match_participants where round_id = ${s.roundIds[r]}`;
      expect(ids.map((x) => x.participant_id)).not.toContain(s.p[out]);
      expect(ids.map((x) => x.participant_id)).toContain(sub);
      const [bye] = await sql`select reason from round_byes where round_id = ${s.roundIds[r]} and participant_id = ${s.p[out]}`;
      expect(bye.reason).toBe('unavailable');
    }
    const statuses = await sql`select id, status, waitlist_position from tournament_participants where id in (${s.p[out]}, ${sub})`;
    expect(statuses.find((x) => x.id === s.p[out])!.status).toBe('withdrawn');
    expect(statuses.find((x) => x.id === sub)!.status).toBe('substitute');
    const pts = await pointsByLabel(s);
    expect(pts[out].played).toBe(3); // keeps the 3 rounds already played
    const [log] = await sql`select reason, after from audit_log where action = 'substitution.apply' and tournament_id = ${s.tournamentId}`;
    expect(log.reason).toBe('injured wrist');
  });

  test('a substitution that would rewrite a played match is refused with an explanation', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 3, waitlist: 1 });
    await playRound(s, 1);
    const out = await someoneIn(s, 1);
    const err = await expectError(substitute(sql, {
      actorId: s.owner, tournamentId: s.tournamentId, outParticipantId: s.p[out], inParticipantId: s.p['P09'], method: 'manual', policy: 'keep_with_original',
      fromRound: 1, reason: 'left early', idempotencyKey: key(),
    }), 'sub.touches_played_match');
    expect(JSON.stringify(err.details)).toContain('round 2');
    const [n] = await sql`select count(*)::int as n from substitutions where tournament_id = ${s.tournamentId}`;
    expect(n.n).toBe(0);
  });

  test('point policies through the database: keep, transfer, temporary credit to original', async () => {
    for (const policy of ['keep_with_original', 'transfer_to_substitute', 'credit_original'] as const) {
      const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 3, waitlist: 1, seed: `pol-${policy}` });
      await playRound(s, 1, 16);
      const out = await someoneIn(s, 1); // won 16 in round 1
      await substitute(sql, {
        actorId: s.owner, tournamentId: s.tournamentId, outParticipantId: s.p[out], inParticipantId: s.p['P09'],
        method: policy === 'credit_original' ? 'temporary' : 'manual', policy, fromRound: 2, toRound: policy === 'credit_original' ? 2 : undefined,
        reason: 'policy test', idempotencyKey: key(),
      });
      await playRound(s, 2, 16);
      const subSide = (await sidesOf(sql, s, s.matches[2][0])).A.includes('P09') ? 'A' : 'B';
      const pts = await pointsByLabel(s);
      if (policy === 'keep_with_original') { expect(pts[out].pointsFor).toBe(16); expect(pts.P09?.pointsFor ?? 0).toBeGreaterThan(0); }
      if (policy === 'transfer_to_substitute') { expect(pts[out].pointsFor).toBe(0); expect(pts.P09.pointsFor).toBeGreaterThanOrEqual(16 + 8); }
      if (policy === 'credit_original') { expect(pts.P09?.pointsFor ?? 0).toBe(0); expect(pts[out].played).toBe(2); }
      expect(subSide).toBeDefined();
    }
  });

  test('warns the organizer when a substitution changes who qualifies for the knockout', async () => {
    const base = defaultConfig('americano');
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 3, waitlist: 1, config: { knockout: { ...base.knockout!, qualifiers: 2 } } });
    // unambiguous ranking: court 1 side A wins 20-4 (top 2), court 2 side A wins 14-10
    const [m1, m2] = s.matches[1];
    await submitResult(sql, { actorId: s.owner, matchId: m1, score: { a: 20, b: 4 }, idempotencyKey: key(), expectedVersion: await version(sql, m1) });
    await submitResult(sql, { actorId: s.owner, matchId: m2, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, m2) });
    const [out, partner] = (await sidesOf(sql, s, m1)).A;
    const temp = await substitute(sql, {
      actorId: s.owner, tournamentId: s.tournamentId, outParticipantId: s.p[partner], inParticipantId: s.p['P09'], method: 'temporary',
      policy: 'credit_original', fromRound: 2, toRound: 2, reason: 'doctor visit', idempotencyKey: key(),
    });
    expect(temp.warnings.map((w) => w.code)).not.toContain('sub.qualification_changed'); // temporary: still qualifies
    const res = await substitute(sql, {
      actorId: s.owner, tournamentId: s.tournamentId, outParticipantId: s.p[out], inParticipantId: s.p['P09'], method: 'manual',
      policy: 'keep_with_original', fromRound: 3, reason: 'left the venue', idempotencyKey: key(),
    });
    expect(res.warnings.map((w) => w.code)).toContain('sub.qualification_changed'); // a top-2 player withdrew
  });

  test('replaying a substitution request does not apply it twice; assistants cannot substitute', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 2, waitlist: 2 });
    const k = key();
    const out = await someoneIn(s, 1);
    const input = { actorId: s.owner, tournamentId: s.tournamentId, outParticipantId: s.p[out], method: 'automatic_waitlist' as const, policy: 'keep_with_original' as const, fromRound: 1, reason: 'no-show', idempotencyKey: k };
    const a = await substitute(sql, input);
    const b = await substitute(sql, input);
    expect(b.replayed).toBe(true);
    expect(b.substitutionId).toBe(a.substitutionId);
    await expectError(substitute(sql, { ...input, actorId: s.assistant, idempotencyKey: key() }), 'forbidden');
  });
});

describe('knockout: Americano top 8 players -> 4 balanced pairs -> semis -> final -> champion', () => {
  test('advancement, safe corrections, no draws, champion and completion', async () => {
    const s = await seedAmericano(sql, { players: 10, courts: 2, rounds: 3 });
    for (const r of [1, 2, 3]) await playRound(s, r, 13 + r);
    const st = (await latestStandings(sql, s.stageId))!;
    const top8 = st.slice(0, 8).map((x) => x.competitor); // 8 players -> 4 pairs -> semifinals
    const pairs = formKnockoutPairs(top8, 'balanced');
    if (!pairs.ok) throw new Error('pairs');
    const ko = await createKnockout(sql, { actorId: s.owner, tournamentId: s.tournamentId, entrants: pairs.value.map((p) => ({ participants: p })), thirdPlace: false });
    const sf1 = ko.matches['R1-M1'];
    const final = ko.matches['F'];
    const [f0] = await sql`select status from matches where id = ${final}`;
    expect(f0.status).toBe('scheduled');

    await expectError(submitResult(sql, { actorId: s.owner, matchId: sf1, score: { a: 12, b: 12 }, idempotencyKey: key(), expectedVersion: await version(sql, sf1) }), 'score.draw_in_knockout');
    await expectError(submitResult(sql, { actorId: s.owner, matchId: final, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, final) }), 'match_not_ready');

    const sf1Sides = await sql`select side, participant_id from match_participants where match_id = ${sf1}`;
    const ofSide = (x: string) => sf1Sides.filter((r) => r.side === x).map((r) => r.participant_id).sort();
    await submitResult(sql, { actorId: s.owner, matchId: sf1, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, sf1) });
    let finalA = (await sql`select participant_id from match_participants where match_id = ${final} and side = 'A'`).map((r) => r.participant_id).sort();
    expect(finalA).toEqual(ofSide('A'));

    // correction before the final is played: the final's side A follows the new winner
    await submitResult(sql, { actorId: s.owner, matchId: sf1, score: { a: 9, b: 15 }, idempotencyKey: key(), expectedVersion: await version(sql, sf1), reason: 'sides swapped' });
    finalA = (await sql`select participant_id from match_participants where match_id = ${final} and side = 'A'`).map((r) => r.participant_id).sort();
    expect(finalA).toEqual(ofSide('B'));

    const sf2 = ko.matches['R1-M2'];
    await submitResult(sql, { actorId: s.owner, matchId: sf2, score: { a: 20, b: 4 }, idempotencyKey: key(), expectedVersion: await version(sql, sf2) });
    const [f1] = await sql`select status from matches where id = ${final}`;
    expect(f1.status).toBe('ready');
    const done = await submitResult(sql, { actorId: s.owner, matchId: final, score: { a: 13, b: 11 }, idempotencyKey: key(), expectedVersion: await version(sql, final) });
    expect(done.champion?.sort()).toEqual(ofSide('B'));
    const [t] = await sql`select status from tournaments where id = ${s.tournamentId}`;
    expect(t.status).toBe('completed');

    // correcting a semifinal after the final is played would invalidate the final: refused
    await expectError(submitResult(sql, { actorId: s.owner, matchId: sf1, score: { a: 15, b: 9 }, idempotencyKey: key(), expectedVersion: await version(sql, sf1), reason: 'late fix' }), 'downstream_played');

    // ...but the final itself can be corrected after completion (admin + reason): the champion changes.
    await expectError(submitResult(sql, { actorId: s.assistant, matchId: final, score: { a: 10, b: 14 }, idempotencyKey: key(), expectedVersion: await version(sql, final), reason: 'x' }), 'forbidden');
    const fixed = await submitResult(sql, { actorId: s.admin, matchId: final, score: { a: 10, b: 14 }, idempotencyKey: key(), expectedVersion: await version(sql, final), reason: 'final score entered backwards' });
    const finalB = (await sql`select participant_id from match_participants where match_id = ${final} and side = 'B'`).map((r) => r.participant_id).sort();
    expect(fixed.champion?.sort()).toEqual(finalB);
    const [t2] = await sql`select status from tournaments where id = ${s.tournamentId}`;
    expect(t2.status).toBe('completed');
    // no brand-new results in a completed tournament
    const qualifyingMatch = s.matches[1][0];
    await sql`update match_results set status = 'voided' where match_id = ${qualifyingMatch}`; // simulate a match without a result
    await expectError(submitResult(sql, { actorId: s.owner, matchId: qualifyingMatch, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, qualifyingMatch) }), 'tournament_not_running');
  });

  test('knockout entrants must be active players of this tournament', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 1, waitlist: 1 });
    await expectError(createKnockout(sql, { actorId: s.owner, tournamentId: s.tournamentId, entrants: [{ participants: [s.p.P01, s.p.P09] }, { participants: [s.p.P02, s.p.P03] }], thirdPlace: false }), 'inactive_participant');
    await expectError(createKnockout(sql, { actorId: s.owner, tournamentId: s.tournamentId, entrants: [{ participants: [s.p.P01, s.p.P02] }, { participants: [s.p.P02, s.p.P03] }], thirdPlace: false }), 'duplicate_entrant');
    await expectError(createKnockout(sql, { actorId: s.assistant, tournamentId: s.tournamentId, entrants: [{ participants: [s.p.P01, s.p.P02] }, { participants: [s.p.P03, s.p.P04] }], thirdPlace: false }), 'forbidden');
  });
});

describe('rule changes and reproducibility', () => {
  test('a running tournament explains the impact first; history stays reproducible', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 2 });
    await playRound(s, 1);
    const [snapV1] = await sql`select rows, config_version, jsonb_typeof(rows) as t from standings_snapshots where stage_id = ${s.stageId} order by seq desc limit 1`;
    expect(snapV1.t).toBe('array');
    const next = { ...defaultConfig('americano'), ranking: { ...defaultConfig('americano').ranking, primary: 'win_pct' } };

    const preview = await updateTournamentConfig(sql, { actorId: s.owner, tournamentId: s.tournamentId, config: next });
    expect(preview.applied).toBe(false);
    expect(preview.impacts.map((i) => i.code)).toContain('impact.ranking');
    const [still] = await sql`select config_version from tournaments where id = ${s.tournamentId}`;
    expect(still.config_version).toBe(1);

    const applied = await updateTournamentConfig(sql, { actorId: s.owner, tournamentId: s.tournamentId, config: next, acknowledgeImpacts: true });
    expect(applied.applied).toBe(true);
    expect(applied.configVersion).toBe(2);
    const [snapV2] = await sql`select config_version from standings_snapshots where stage_id = ${s.stageId} order by seq desc limit 1`;
    expect(snapV2.config_version).toBe(2);

    // Rebuild the version-1 standings from the stored version-1 rules + stored results: identical to the old snapshot.
    const [v1] = await sql`select config from tournament_config_versions where tournament_id = ${s.tournamentId} and version = 1`;
    const matches = await loadConfirmedMatches(sql, s.stageId, false);
    const competitors = (await sql`select id from tournament_participants where tournament_id = ${s.tournamentId}`).map((r) => r.id);
    const rests = new Map<string, number>();
    const replay = computeStandings(json(v1.config).ranking, { competitors, matches, rests }).standings;
    expect(replay).toEqual(json(snapV1.rows));

    await expectError(updateTournamentConfig(sql, { actorId: s.owner, tournamentId: s.tournamentId, config: { ...next, scoring: { mode: 'points_total', total: 0 } } }), 'config_invalid');
    await expectError(updateTournamentConfig(sql, { actorId: s.assistant, tournamentId: s.tournamentId, config: next }), 'forbidden');
  });

  test('rest compensation is computed from stored rests (5 players, 1 court)', async () => {
    const base = defaultConfig('americano');
    const s = await seedAmericano(sql, { players: 5, courts: 1, rounds: 5, config: { ranking: { ...base.ranking, restCompensation: 'fixed_points', restFixedPoints: 10 } } });
    for (const r of [1, 2]) await playRound(s, r);
    const st = (await latestStandings(sql, s.stageId))!;
    const rested = st.filter((x) => x.rests > 0);
    expect(rested.length).toBe(2);
    for (const r of rested) expect(r.restCredit).toBe(10 * r.rests);
    // rests in rounds 3-5 (not played yet) must not be credited
    const [future] = await sql`select count(*)::int as n from round_byes where round_id in (${s.roundIds[3]}, ${s.roundIds[4]}, ${s.roundIds[5]})`;
    expect(future.n).toBe(3);
  });
});

describe('HTTP layer (edge function handler)', () => {
  const call = (path: string, body: unknown, token?: string, verify = async (t: string) => (t.startsWith('user:') ? t.slice(5) : null)) =>
    handleRequest(new Request(`http://local/functions/v1/tournament-ops${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body),
    }), { sql, verifyUser: verify });

  test('auth required, actor cannot be spoofed, errors mapped, success returns data', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 1 });
    const m = s.matches[1][0];
    const body = { matchId: m, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, m) };
    expect((await call('/results/submit', body)).status).toBe(401);
    expect((await call('/results/submit', body, 'garbage')).status).toBe(401);
    // an outsider claiming to be the owner in the body is still the outsider
    const spoof = await call('/results/submit', { ...body, actorId: s.owner }, `user:${s.outsider}`);
    expect(spoof.status).toBe(403);
    const bad = await call('/results/submit', { ...body, score: { a: 30, b: 0 } }, `user:${s.owner}`);
    expect(bad.status).toBe(422);
    expect((await bad.json()).error.code).toBe('score.total_mismatch');
    const okRes = await call('/results/submit', body, `user:${s.owner}`);
    expect(okRes.status).toBe(200);
    expect((await okRes.json()).data.status).toBe('confirmed');
    expect((await call('/nope', {}, `user:${s.owner}`)).status).toBe(404);
    const malformed = await call('/results/submit', { ...body, matchId: 'not-a-uuid' }, `user:${s.owner}`);
    expect(malformed.status).toBe(422);
  });
});
