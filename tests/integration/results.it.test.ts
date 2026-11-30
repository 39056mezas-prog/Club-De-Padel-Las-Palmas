import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { confirmSubmission, rejectSubmission, submitResult, voidResult, ServiceError, latestStandings, type Sql } from '../../src/server/index.ts';
import { key, makeDb, seedAmericano, sidesOf, version, type Seeded, type TestDb } from './fixtures.ts';

let db: TestDb;
let sql: Sql;
beforeAll(async () => { db = await makeDb(); sql = db.sql; });
afterAll(async () => { await db.drop(); });

async function points(s: Seeded) {
  const st = await latestStandings(sql, s.stageId);
  return Object.fromEntries((st ?? []).map((r) => [s.label[r.competitor], r.pointsFor]));
}
async function expectError(p: Promise<unknown>, code: string, status?: number) {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ServiceError);
    expect((e as ServiceError).code).toBe(code);
    if (status) expect((e as ServiceError).status).toBe(status);
    return e as ServiceError;
  }
  throw new Error(`expected error ${code}, but it succeeded`);
}
const countResults = async (matchId: string) => (await sql`select count(*)::int as n from match_results where match_id = ${matchId}`)[0].n;

describe('staff results', () => {
  test('confirming a valid result updates match, standings and audit in one go', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 3 });
    const m = s.matches[1][0];
    const sides = await sidesOf(sql, s, m);
    const r = await submitResult(sql, { actorId: s.owner, matchId: m, score: { a: 15, b: 9 }, idempotencyKey: key(), expectedVersion: await version(sql, m) });
    expect(r.status).toBe('confirmed');
    const pts = await points(s);
    for (const l of sides.A) expect(pts[l]).toBe(15);
    for (const l of sides.B) expect(pts[l]).toBe(9);
    const [match] = await sql`select status from matches where id = ${m}`;
    expect(match.status).toBe('completed');
    const [a] = await sql`select action from audit_log where entity_id = ${m}`;
    expect(a.action).toBe('result.confirm');
    const [snap] = await sql`select config_version, engine_version, results_version from standings_snapshots where stage_id = ${s.stageId} order by seq desc limit 1`;
    expect(snap.config_version).toBe(1);
    expect(snap.results_version).toBe(1);
  });

  test('an invalid score is rejected by the server and nothing is written', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 2 });
    const m = s.matches[1][0];
    const err = await expectError(submitResult(sql, { actorId: s.owner, matchId: m, score: { a: 13, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, m) }), 'score.total_mismatch', 422);
    expect(err.message).toContain('24');
    expect(await countResults(m)).toBe(0);
    expect(await latestStandings(sql, s.stageId)).toBeNull();
  });

  test('replaying the same request (same key) is safe: one result, same answer', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 2 });
    const m = s.matches[1][0];
    const k = key();
    const v = await version(sql, m);
    const first = await submitResult(sql, { actorId: s.owner, matchId: m, score: { a: 14, b: 10 }, idempotencyKey: k, expectedVersion: v });
    const again = await submitResult(sql, { actorId: s.owner, matchId: m, score: { a: 14, b: 10 }, idempotencyKey: k, expectedVersion: v });
    expect(again.replayed).toBe(true);
    expect(again.resultId).toBe(first.resultId);
    expect(await countResults(m)).toBe(1);
    await expectError(submitResult(sql, { actorId: s.owner, matchId: m, score: { a: 4, b: 20 }, idempotencyKey: k, expectedVersion: v }), 'idempotency_key_reused', 409);
  });

  test('a double tap with a new key but the old version is refused as stale', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 2 });
    const m = s.matches[1][0];
    const v = await version(sql, m);
    await submitResult(sql, { actorId: s.owner, matchId: m, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: v });
    await expectError(submitResult(sql, { actorId: s.owner, matchId: m, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: v }), 'stale_version', 409);
    expect(await countResults(m)).toBe(1);
  });

  test('two scorers submitting at the same moment: exactly one wins', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 2 });
    const m = s.matches[1][0];
    const v = await version(sql, m);
    const results = await Promise.allSettled([
      submitResult(sql, { actorId: s.owner, matchId: m, score: { a: 16, b: 8 }, idempotencyKey: key(), expectedVersion: v }),
      submitResult(sql, { actorId: s.assistant, matchId: m, score: { a: 8, b: 16 }, idempotencyKey: key(), expectedVersion: v }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled').length).toBe(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect((rejected.reason as ServiceError).code).toBe('stale_version');
    expect(await countResults(m)).toBe(1);
    const [snaps] = await sql`select count(*)::int as n from standings_snapshots where stage_id = ${s.stageId}`;
    expect(snaps.n).toBe(1);
  });

  test('permissions: outsider refused; assistant confirms but cannot correct; admin corrects with a reason', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 2 });
    const m = s.matches[1][0];
    const sides = await sidesOf(sql, s, m);
    await expectError(submitResult(sql, { actorId: s.outsider, matchId: m, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, m) }), 'forbidden', 403);
    await submitResult(sql, { actorId: s.assistant, matchId: m, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, m) });
    await expectError(submitResult(sql, { actorId: s.assistant, matchId: m, score: { a: 10, b: 14 }, idempotencyKey: key(), expectedVersion: await version(sql, m), reason: 'typo' }), 'forbidden', 403);
    await expectError(submitResult(sql, { actorId: s.admin, matchId: m, score: { a: 10, b: 14 }, idempotencyKey: key(), expectedVersion: await version(sql, m) }), 'reason_required', 422);
    const fixed = await submitResult(sql, { actorId: s.admin, matchId: m, score: { a: 10, b: 14 }, idempotencyKey: key(), expectedVersion: await version(sql, m), reason: 'scorer swapped the sides' });
    expect(fixed.status).toBe('confirmed');
    const pts = await points(s);
    for (const l of sides.A) expect(pts[l]).toBe(10);
    for (const l of sides.B) expect(pts[l]).toBe(14);
    const revs = await sql`select revision, status from match_results where match_id = ${m} order by revision`;
    expect(revs.map((r) => `${r.revision}:${r.status}`)).toEqual(['1:superseded', '2:confirmed']);
    const audits = await sql`select action, reason from audit_log where entity_id = ${m} order by id`;
    expect(audits.map((a) => a.action)).toEqual(['result.confirm', 'result.correct']);
    expect(audits[1].reason).toBe('scorer swapped the sides');
  });

  test('results cannot be entered before the tournament starts', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 1, status: 'registration' });
    const m = s.matches[1][0];
    await expectError(submitResult(sql, { actorId: s.owner, matchId: m, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, m) }), 'tournament_not_running', 409);
  });

  test('walkover gets the configured score; abandoned matches do not count in standings', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 1 });
    const [m1, m2] = s.matches[1];
    await submitResult(sql, { actorId: s.owner, matchId: m1, outcome: 'walkover', walkoverWinner: 'B', idempotencyKey: key(), expectedVersion: await version(sql, m1) });
    const [r] = await sql`select score from match_results where match_id = ${m1} and status = 'confirmed'`;
    expect(typeof r.score === 'string' ? JSON.parse(r.score) : r.score).toEqual({ a: 0, b: 24 });
    await submitResult(sql, { actorId: s.owner, matchId: m2, outcome: 'abandoned', score: { a: 5, b: 3 }, idempotencyKey: key(), expectedVersion: await version(sql, m2) });
    const sides2 = await sidesOf(sql, s, m2);
    const st = await latestStandings(sql, s.stageId);
    const row = st!.find((x) => s.label[x.competitor] === sides2.A[0])!;
    expect(row.played).toBe(0);
    const [mm] = await sql`select status from matches where id = ${m2}`;
    expect(mm.status).toBe('abandoned');
  });

  test('void: admin removes a confirmed result; standings roll back', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 1 });
    const m = s.matches[1][0];
    await submitResult(sql, { actorId: s.owner, matchId: m, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, m) });
    await expectError(voidResult(sql, { actorId: s.assistant, matchId: m, reason: 'wrong match', expectedVersion: await version(sql, m) }), 'forbidden');
    await voidResult(sql, { actorId: s.owner, matchId: m, reason: 'entered on the wrong court', expectedVersion: await version(sql, m) });
    const st = await latestStandings(sql, s.stageId);
    expect(st!.every((r) => r.played === 0)).toBe(true);
    const [mm] = await sql`select status from matches where id = ${m}`;
    expect(mm.status).toBe('scheduled');
  });
});

describe('player-submitted results', () => {
  test('disabled by default: players cannot submit', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 1 });
    const m = s.matches[1][0];
    const sides = await sidesOf(sql, s, m);
    await expectError(submitResult(sql, { actorId: s.playerUser[sides.A[0]], matchId: m, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, m) }), 'forbidden', 403);
  });

  test('enabled: submission waits for staff; standings only change after confirmation', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 1, allowPlayerSubmission: true });
    const m = s.matches[1][0];
    const sides = await sidesOf(sql, s, m);
    const notInMatch = Object.keys(s.p).find((l) => !sides.A.includes(l) && !sides.B.includes(l))!;
    await expectError(submitResult(sql, { actorId: s.playerUser[notInMatch], matchId: m, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, m) }), 'forbidden');
    await expectError(submitResult(sql, { actorId: s.playerUser[sides.A[0]], matchId: m, score: { a: 14, b: 11 }, idempotencyKey: key(), expectedVersion: await version(sql, m) }), 'score.total_mismatch');
    await expectError(submitResult(sql, { actorId: s.playerUser[sides.A[0]], matchId: m, outcome: 'walkover', walkoverWinner: 'A', idempotencyKey: key(), expectedVersion: await version(sql, m) }), 'forbidden');

    const sub = await submitResult(sql, { actorId: s.playerUser[sides.A[0]], matchId: m, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, m) });
    expect(sub.status).toBe('submitted');
    expect(await latestStandings(sql, s.stageId)).toBeNull(); // official standings untouched

    const ok = await confirmSubmission(sql, { actorId: s.assistant, resultId: sub.resultId, expectedVersion: await version(sql, m) });
    expect(ok.status).toBe('confirmed');
    expect((await points(s))[sides.A[0]]).toBe(14);
    await expectError(submitResult(sql, { actorId: s.playerUser[sides.B[0]], matchId: m, score: { a: 10, b: 14 }, idempotencyKey: key(), expectedVersion: await version(sql, m) }), 'already_confirmed');
  });

  test('both sides disagree: match is disputed until staff decides', async () => {
    const s = await seedAmericano(sql, { players: 8, courts: 2, rounds: 1, allowPlayerSubmission: true });
    const m = s.matches[1][0];
    const sides = await sidesOf(sql, s, m);
    const a = await submitResult(sql, { actorId: s.playerUser[sides.A[0]], matchId: m, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, m) });
    const b = await submitResult(sql, { actorId: s.playerUser[sides.B[0]], matchId: m, score: { a: 12, b: 12 }, idempotencyKey: key(), expectedVersion: await version(sql, m) });
    expect(b.status).toBe('disputed');
    const [mm] = await sql`select status from matches where id = ${m}`;
    expect(mm.status).toBe('disputed');
    await expectError(confirmSubmission(sql, { actorId: s.playerUser[sides.A[0]], resultId: a.resultId, expectedVersion: await version(sql, m) }), 'forbidden');
    await rejectSubmission(sql, { actorId: s.assistant, resultId: b.resultId, reason: 'score not agreed' });
    const ok = await confirmSubmission(sql, { actorId: s.assistant, resultId: a.resultId, expectedVersion: await version(sql, m) });
    expect(ok.status).toBe('confirmed');
    const statuses = await sql`select status from match_results where match_id = ${m} order by revision`;
    expect(statuses.map((x) => x.status)).toEqual(['confirmed', 'voided']);
  });
});
