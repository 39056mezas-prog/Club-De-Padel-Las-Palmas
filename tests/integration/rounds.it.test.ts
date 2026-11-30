import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import {
  generateRounds, previewRounds, submitResult, handleRequest, defaultConfig, ServiceError, type Sql, type GenerateInput,
} from '../../src/server/index.ts';
import { key, makeDb, roundCount, seedRoster, version, type Roster, type TestDb } from './fixtures.ts';

let db: TestDb;
let sql: Sql;
beforeAll(async () => { db = await makeDb(); sql = db.sql; });
afterAll(async () => { await db.drop(); });

async function expectError(p: Promise<unknown>, code: string, status?: number) {
  try { await p; } catch (e) {
    if (!(e instanceof ServiceError)) throw e;
    expect(e.code).toBe(code);
    if (status) expect(e.status).toBe(status);
    return e;
  }
  throw new Error(`expected error ${code}, but it succeeded`);
}
const americano = (rounds: number, extra: object = {}) => ({ schedule: { rounds, ...extra } });
const gen = async (r: Roster, o: Partial<GenerateInput> = {}) =>
  generateRounds(sql, { actorId: r.owner, tournamentId: r.tournamentId, idempotencyKey: key(), expectedRoundCount: await roundCount(sql, r.tournamentId), ...o });

/** Every round: no player twice, no court twice, courts belong to the tournament. */
async function assertScheduleIntegrity(r: Roster) {
  const dupPlayers = await sql`select round_id, participant_id, count(*)::int from match_participants where tournament_id = ${r.tournamentId} group by 1, 2 having count(*) > 1`;
  expect(dupPlayers.length).toBe(0);
  const dupCourts = await sql`select round_id, court_id, count(*)::int from matches where tournament_id = ${r.tournamentId} and court_id is not null group by 1, 2 having count(*) > 1`;
  expect(dupCourts.length).toBe(0);
  const bothWays = await sql`select 1 from round_byes b join match_participants mp on mp.round_id = b.round_id and mp.participant_id = b.participant_id where b.tournament_id = ${r.tournamentId}`;
  expect(bothWays.length).toBe(0);
}
async function gamesPerPlayer(r: Roster) {
  const rows = await sql`select tp.id, (select count(*)::int from match_participants mp where mp.participant_id = tp.id) as g
                         from tournament_participants tp where tp.tournament_id = ${r.tournamentId}`;
  return rows.map((x) => x.g as number);
}
async function maxPartnerRepeat(r: Roster) {
  const [x] = await sql`select coalesce(max(n), 0)::int as m from (
      select least(a.participant_id, b.participant_id) as x, greatest(a.participant_id, b.participant_id) as y, count(*) as n
      from match_participants a join match_participants b on a.match_id = b.match_id and a.side = b.side and a.participant_id < b.participant_id
      where a.tournament_id = ${r.tournamentId} group by 1, 2) t`;
  return x.m;
}

describe('Americano generation', () => {
  test('16 players, 4 courts, 7 rounds: complete, valid, no repeated partners, everyone plays every round', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 16, courts: 4, config: americano(7) });
    const res = await gen(r);
    expect(res.rounds.length).toBe(7);
    expect(res.totalRounds).toBe(7);
    expect(res.rounds.every((x) => x.matches.length === 4 && x.matches.every((m) => m.matchId && m.sideA.length === 2 && m.sideB.length === 2))).toBe(true);
    expect(res.rounds[0].matches.map((m) => m.court?.number)).toEqual([1, 2, 3, 4]);
    const [n] = await sql`select count(*)::int as n from matches where tournament_id = ${r.tournamentId}`;
    expect(n.n).toBe(28);
    await assertScheduleIntegrity(r);
    expect(await maxPartnerRepeat(r)).toBe(1);
    expect(new Set(await gamesPerPlayer(r))).toEqual(new Set([7]));
    const [t] = await sql`select status from tournaments where id = ${r.tournamentId}`;
    expect(t.status).toBe('in_progress');
    const [a] = await sql`select action from audit_log where tournament_id = ${r.tournamentId} and action like 'schedule.%'`;
    expect(a.action).toBe('schedule.generate');
    const [g] = await sql`select count(*)::int as n from rounds where tournament_id = ${r.tournamentId} and generation_id = ${res.generationId!}`;
    expect(g.n).toBe(7);
  });

  test('10 players, 2 courts, 5 rounds: 2 rests per round stored, rests and games perfectly even', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 10, courts: 2, config: americano(5) });
    const res = await gen(r);
    expect(res.rounds.every((x) => x.resting.length === 2)).toBe(true);
    expect(res.warnings.map((w) => w.code)).toContain('americano.resting_players');
    await assertScheduleIntegrity(r);
    expect(new Set(await gamesPerPlayer(r))).toEqual(new Set([4]));
    const rests = await sql`select participant_id, count(*)::int as n from round_byes where tournament_id = ${r.tournamentId} and reason = 'rest' group by 1`;
    expect(rests.length).toBe(10);
    expect(rests.every((x) => x.n === 1)).toBe(true);
  });

  test('odd count (9 players, 2 courts, 6 rounds): fair within one match, nobody rests twice in a row', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 9, courts: 2, config: americano(6) });
    const res = await gen(r);
    const games = await gamesPerPlayer(r);
    expect(Math.max(...games) - Math.min(...games)).toBeLessThanOrEqual(1);
    for (let i = 1; i < res.rounds.length; i++) {
      const prev = new Set(res.rounds[i - 1].resting.map((x) => x.participantId));
      expect(res.rounds[i].resting.some((x) => prev.has(x.participantId))).toBe(false);
    }
    await assertScheduleIntegrity(r);
  });

  test('more courts than needed: only usable courts get matches', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 8, courts: 4, config: americano(3) });
    const res = await gen(r);
    expect(res.rounds.every((x) => x.matches.length === 2)).toBe(true);
    expect(res.warnings.map((w) => w.code)).toContain('americano.idle_courts');
  });

  test('incremental: generate 2 rounds, then the rest; earlier rounds untouched', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 8, courts: 2, config: americano(5) });
    const first = await gen(r, { count: 2 });
    expect(first.totalRounds).toBe(2);
    const before = await sql`select match_id, participant_id from match_participants where tournament_id = ${r.tournamentId} order by 1, 2`;
    const rest = await gen(r);
    expect(rest.rounds.map((x) => x.number)).toEqual([3, 4, 5]);
    const after = await sql`select mp.match_id, mp.participant_id from match_participants mp join rounds rd on rd.id = mp.round_id
                            where mp.tournament_id = ${r.tournamentId} and rd.number <= 2 order by 1, 2`;
    expect(after).toEqual(before);
    expect(await maxPartnerRepeat(r)).toBe(1);
    await expectError(gen(r), 'schedule_complete', 409);
  });

  test('a late player is unavailable (not resting) in the first generated round', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 9, courts: 2, config: americano(2) });
    const res = await gen(r, { unavailable: [r.p.P01] });
    expect(res.rounds[0].unavailable.map((x) => x.name)).toEqual(['P01']);
    const [b] = await sql`select reason from round_byes where participant_id = ${r.p.P01} and round_id = ${res.rounds[0].roundId!}`;
    expect(b.reason).toBe('unavailable');
    await expectError(gen(r, { unavailable: ['00000000-0000-0000-0000-000000000000'] }), 'unavailable_unknown');
  });
});

describe('validation', () => {
  test('missing rounds, no courts, too few players, impossible repeat rules, wrong status', async () => {
    const noRounds = await seedRoster(sql, { format: 'americano', players: 8, courts: 2 });
    await expectError(gen(noRounds), 'rounds_missing', 422);

    const noCourts = await seedRoster(sql, { format: 'americano', players: 8, courts: 0, config: americano(3) });
    await expectError(gen(noCourts), 'no_courts', 422);

    const three = await seedRoster(sql, { format: 'americano', players: 3, courts: 1, config: americano(3) });
    await expectError(gen(three), 'americano.too_few_players', 422);

    const impossible = await seedRoster(sql, { format: 'americano', players: 8, courts: 2, config: americano(10, { partnerRepeats: 'forbid' }) });
    const e = await expectError(gen(impossible), 'americano.partner_repeat_impossible', 422);
    expect(JSON.stringify(e.details)).toContain('Reduce rounds');

    const done = await seedRoster(sql, { format: 'americano', players: 8, courts: 2, config: americano(3), status: 'completed' });
    await expectError(gen(done), 'tournament_closed_for_scheduling', 409);

    const badCfg = await seedRoster(sql, { format: 'americano', players: 8, courts: 2, config: { schedule: { rounds: 0 } } as any });
    await expectError(gen(badCfg), 'config_invalid', 422);
    for (const x of [noRounds, noCourts, three, impossible, done, badCfg]) expect(await roundCount(sql, x.tournamentId)).toBe(0);
  });

  test('withdrawn and waitlisted players are never scheduled; check-in can be required', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 10, courts: 2, config: americano(2) });
    await sql`update tournament_participants set status = 'withdrawn' where id = ${r.p.P01}`;
    await sql`update tournament_participants set status = 'waitlisted', waitlist_position = 1 where id = ${r.p.P02}`;
    await gen(r);
    const used = await sql`select distinct participant_id from match_participants where tournament_id = ${r.tournamentId}`;
    expect(used.map((x) => x.participant_id)).not.toContain(r.p.P01);
    expect(used.map((x) => x.participant_id)).not.toContain(r.p.P02);

    const c = await seedRoster(sql, { format: 'americano', players: 8, courts: 2, config: americano(2, { requireCheckIn: true }) });
    await expectError(gen(c), 'americano.too_few_players');
    await sql`update tournament_participants set status = 'checked_in' where tournament_id = ${c.tournamentId}`;
    const ok = await gen(c);
    expect(ok.rounds.length).toBe(2);
  });
});

describe('duplicates, concurrency, permissions, rollback', () => {
  test('same request twice returns the same schedule; a reused key with other inputs is refused', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 8, courts: 2, config: americano(3) });
    const k = key();
    const a = await generateRounds(sql, { actorId: r.owner, tournamentId: r.tournamentId, idempotencyKey: k, expectedRoundCount: 0 });
    const b = await generateRounds(sql, { actorId: r.owner, tournamentId: r.tournamentId, idempotencyKey: k, expectedRoundCount: 0 });
    expect(b.replayed).toBe(true);
    expect(b.generationId).toBe(a.generationId);
    expect(b.rounds.map((x) => x.roundId)).toEqual(a.rounds.map((x) => x.roundId));
    expect(await roundCount(sql, r.tournamentId)).toBe(3);
    await expectError(generateRounds(sql, { actorId: r.owner, tournamentId: r.tournamentId, idempotencyKey: k, expectedRoundCount: 0, count: 1 }), 'idempotency_key_reused', 409);
  });

  test('a second click with a new key but an outdated view is refused as stale', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 8, courts: 2, config: americano(4) });
    await generateRounds(sql, { actorId: r.owner, tournamentId: r.tournamentId, idempotencyKey: key(), expectedRoundCount: 0, count: 2 });
    const e = await expectError(generateRounds(sql, { actorId: r.owner, tournamentId: r.tournamentId, idempotencyKey: key(), expectedRoundCount: 0, count: 2 }), 'stale_schedule', 409);
    expect((e.details as any).currentRoundCount).toBe(2);
    expect(await roundCount(sql, r.tournamentId)).toBe(2);
  });

  test('concurrent generation: exactly one succeeds, no duplicate rounds', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 12, courts: 3, config: americano(5) });
    const attempts = await Promise.allSettled(
      [r.owner, r.admin, r.owner].map((actorId) => generateRounds(sql, { actorId, tournamentId: r.tournamentId, idempotencyKey: key(), expectedRoundCount: 0 })),
    );
    expect(attempts.filter((x) => x.status === 'fulfilled').length).toBe(1);
    for (const x of attempts.filter((x) => x.status === 'rejected') as PromiseRejectedResult[]) expect((x.reason as ServiceError).code).toBe('stale_schedule');
    expect(await roundCount(sql, r.tournamentId)).toBe(5);
    const dupNumbers = await sql`select number from rounds where tournament_id = ${r.tournamentId} group by number having count(*) > 1`;
    expect(dupNumbers.length).toBe(0);
    await assertScheduleIntegrity(r);
  });

  test('permissions: outsider and assistant cannot generate; assistant can preview; preview writes nothing', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 8, courts: 2, config: americano(3) });
    await expectError(gen(r, { actorId: r.outsider }), 'forbidden', 403);
    await expectError(gen(r, { actorId: r.assistant }), 'forbidden', 403);
    await expectError(previewRounds(sql, { actorId: r.outsider, tournamentId: r.tournamentId }), 'forbidden', 403);
    const pv = await previewRounds(sql, { actorId: r.assistant, tournamentId: r.tournamentId });
    expect(pv.rounds.length).toBe(3);
    expect(pv.rounds[0].matches[0].matchId).toBeUndefined();
    expect(await roundCount(sql, r.tournamentId)).toBe(0);
    const [g] = await sql`select count(*)::int as n from schedule_generations where tournament_id = ${r.tournamentId}`;
    expect(g.n).toBe(0);
    // preview shows exactly what generate then writes
    const real = await gen(r, { actorId: r.admin });
    const names = (x: typeof pv) => x.rounds.map((rd) => rd.matches.map((m) => [m.court?.number, m.sideA.map((p) => p.name), m.sideB.map((p) => p.name)]));
    expect(names(real)).toEqual(names(pv));
  });

  test('a failure in the middle of generation leaves nothing behind (transaction rollback)', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 12, courts: 3, config: americano(4) });
    // Simulate a crash after a few matches were written.
    await sql.unsafe(`
      create or replace function pg_temp_fail_5th_match() returns trigger language plpgsql as $$
      begin
        if (select count(*) from matches where tournament_id = new.tournament_id) >= 4 then raise exception 'simulated failure'; end if;
        return new;
      end $$;`);
    await sql.unsafe(`create trigger it_fail_match before insert on matches for each row
                      when (new.tournament_id = '${r.tournamentId}') execute function pg_temp_fail_5th_match()`);
    try {
      await expect(gen(r)).rejects.toThrow('simulated failure');
    } finally {
      await sql.unsafe('drop trigger it_fail_match on matches');
      await sql.unsafe('drop function pg_temp_fail_5th_match()');
    }
    for (const table of ['rounds', 'matches', 'match_participants', 'round_byes', 'schedule_generations', 'stages']) {
      const [c] = await sql.unsafe(`select count(*)::int as n from ${table} where tournament_id = '${r.tournamentId}'`);
      expect(`${table}:${c.n}`).toBe(`${table}:0`);
    }
    const [t] = await sql`select status from tournaments where id = ${r.tournamentId}`;
    expect(t.status).toBe('registration');
    const ok = await gen(r); // and it works afterwards
    expect(ok.rounds.length).toBe(4);
  });

  test('generation history is append-only', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 8, courts: 2, config: americano(1) });
    const g = await gen(r);
    await expect(sql`delete from schedule_generations where id = ${g.generationId!}`).rejects.toThrow('append-only');
    await expect(sql`update schedule_generations set request = '{}' where id = ${g.generationId!}`).rejects.toThrow('append-only');
  });
});

describe('regenerating unplayed rounds', () => {
  test('after a withdrawal: played rounds kept, later rounds rebuilt without the player', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 9, courts: 2, config: americano(5) });
    const first = await gen(r);
    for (const m of first.rounds[0].matches) {
      await submitResult(sql, { actorId: r.owner, matchId: m.matchId!, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, m.matchId!) });
    }
    const round1Before = await sql`select match_id, participant_id from match_participants where round_id = ${first.rounds[0].roundId!} order by 1, 2`;
    await sql`update tournament_participants set status = 'withdrawn' where id = ${r.p.P03}`;
    const regen = await gen(r, { mode: 'regenerate_unplayed' });
    expect(regen.removedRounds).toBe(4);
    expect(regen.rounds.map((x) => x.number)).toEqual([2, 3, 4, 5]);
    const round1After = await sql`select match_id, participant_id from match_participants where round_id = ${first.rounds[0].roundId!} order by 1, 2`;
    expect(round1After).toEqual(round1Before);
    const later = await sql`select participant_id from match_participants mp join rounds rd on rd.id = mp.round_id where rd.tournament_id = ${r.tournamentId} and rd.number > 1`;
    expect(later.map((x) => x.participant_id)).not.toContain(r.p.P03);
    const old = await sql`select count(*)::int as n from rounds where id in (${first.rounds[1].roundId!}, ${first.rounds[4].roundId!})`;
    expect(old[0].n).toBe(0);
    await assertScheduleIntegrity(r);
    const [a] = await sql`select action from audit_log where tournament_id = ${r.tournamentId} and action = 'schedule.regenerate'`;
    expect(a.action).toBe('schedule.regenerate');
  });

  test('refused when every round has started', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 8, courts: 2, config: americano(1) });
    const g = await gen(r);
    const m = g.rounds[0].matches[0].matchId!;
    await submitResult(sql, { actorId: r.owner, matchId: m, score: { a: 14, b: 10 }, idempotencyKey: key(), expectedVersion: await version(sql, m) });
    await expectError(gen(r, { mode: 'regenerate_unplayed' }), 'nothing_to_regenerate', 409);
  });
});

describe('Mexicano generation', () => {
  test('12 players, 3 courts: round by round from the official standings', async () => {
    const r = await seedRoster(sql, { format: 'mexicano', players: 12, courts: 3, config: { schedule: { rounds: 3, mexicano: { firstRound: 'registration' } } } });
    const r1 = await gen(r);
    expect(r1.rounds.length).toBe(1);
    expect(r1.rounds[0].matches.length).toBe(3);
    await expectError(gen(r), 'previous_round_open', 409); // round 1 not played yet
    for (const [i, m] of r1.rounds[0].matches.entries()) {
      await submitResult(sql, { actorId: r.owner, matchId: m.matchId!, score: { a: 20 - i * 3, b: 4 + i * 3 }, idempotencyKey: key(), expectedVersion: await version(sql, m.matchId!) });
    }
    const [snap] = await sql`select rows from standings_snapshots where tournament_id = ${r.tournamentId} order by seq desc limit 1`;
    const ranking = (typeof snap.rows === 'string' ? JSON.parse(snap.rows) : snap.rows).map((x: any) => x.competitor);
    const r2 = await gen(r);
    const court1 = [...r2.rounds[0].matches[0].sideA, ...r2.rounds[0].matches[0].sideB].map((x) => x.participantId).sort();
    expect(court1).toEqual(ranking.slice(0, 4).sort());
    await assertScheduleIntegrity(r);
  });

  test('first round by skill requires skill levels to be useful; random first round is reproducible in preview', async () => {
    const r = await seedRoster(sql, { format: 'mexicano', players: 8, courts: 2, skill: true, config: { schedule: { rounds: 2, mexicano: { firstRound: 'skill' } } } });
    const g = await gen(r);
    expect(g.rounds[0].matches.length).toBe(2);
    const m = await seedRoster(sql, { format: 'mexicano', players: 8, courts: 2, config: { schedule: { rounds: 2 } } });
    const p1 = await previewRounds(sql, { actorId: m.owner, tournamentId: m.tournamentId });
    const p2 = await previewRounds(sql, { actorId: m.owner, tournamentId: m.tournamentId });
    expect(p1.rounds).toEqual(p2.rounds);
  });
});

describe('fixed-team generation', () => {
  test('round robin, 6 teams on 2 courts: every pair once, time slots, team sides and real players stored', async () => {
    const r = await seedRoster(sql, { format: 'fixed_team', players: 12, courts: 2, teams: true, config: { schedule: { fixedTeam: { kind: 'round_robin' } } } });
    const g = await gen(r);
    const matches = g.rounds.flatMap((x) => x.matches);
    expect(matches.length).toBe(15);
    expect(new Set(matches.map((m) => [m.teamA, m.teamB].sort().join('-'))).size).toBe(15);
    expect(g.rounds.some((x) => x.label.includes('slot'))).toBe(true);
    expect(g.rounds.every((x) => x.matches.length <= 2)).toBe(true);
    const sides = await sql`select count(*)::int as n from match_sides ms join matches m on m.id = ms.match_id where m.tournament_id = ${r.tournamentId} and ms.team_id is null`;
    expect(sides[0].n).toBe(0);
    const [pp] = await sql`select count(*)::int as n from match_participants where tournament_id = ${r.tournamentId}`;
    expect(pp.n).toBe(15 * 4);
    const [byes] = await sql`select count(*)::int as n from round_byes where tournament_id = ${r.tournamentId}`;
    expect(byes.n).toBe(0);
    await assertScheduleIntegrity(r);
    // results feed team standings
    const m = matches[0].matchId!;
    await submitResult(sql, { actorId: r.owner, matchId: m, score: { a: 0, b: 0, sets: [{ a: 6, b: 3 }, { a: 6, b: 4 }] }, idempotencyKey: key(), expectedVersion: await version(sql, m) });
    const [snap] = await sql`select rows from standings_snapshots where tournament_id = ${r.tournamentId} order by seq desc limit 1`;
    const rows = typeof snap.rows === 'string' ? JSON.parse(snap.rows) : snap.rows;
    expect(rows.length).toBe(6);
    expect(r.teams).toContain(rows[0].competitor);
  });

  test('groups + knockout, 8 teams in 2 groups: two group stages, group labels set', async () => {
    const r = await seedRoster(sql, { format: 'fixed_team', players: 16, courts: 4, teams: true,
      config: { schedule: { fixedTeam: { kind: 'groups_knockout', groups: 2, advancePerGroup: 2, thirdPlace: false } } } });
    const g = await gen(r);
    const stages = await sql`select name, kind, config from stages where tournament_id = ${r.tournamentId} order by position`;
    expect(stages.map((s) => s.name)).toEqual(['Group A', 'Group B']);
    expect(g.rounds.flatMap((x) => x.matches).length).toBe(12);
    const labels = await sql`select group_label, count(*)::int as n from teams where tournament_id = ${r.tournamentId} group by 1 order by 1`;
    expect(labels.map((l) => `${l.group_label}:${l.n}`)).toEqual(['A:4', 'B:4']);
    await assertScheduleIntegrity(r);
    await expectError(gen(r), 'schedule_exists', 409);
  });

  test('single elimination, 6 teams: bracket with byes for the top 2 seeds', async () => {
    const r = await seedRoster(sql, { format: 'fixed_team', players: 12, courts: 2, teams: true, config: { schedule: { fixedTeam: { kind: 'single_elimination', thirdPlace: true } } } });
    const g = await gen(r);
    expect(g.bracket).toBeDefined();
    const ms = await sql`select bracket_code, status from matches where tournament_id = ${r.tournamentId} order by bracket_code`;
    expect(ms.map((m) => m.bracket_code)).toEqual(['3P', 'F', 'R1-M2', 'R1-M4', 'R2-M1', 'R2-M2']);
    const [t] = await sql`select status from tournaments where id = ${r.tournamentId}`;
    expect(t.status).toBe('knockout');
  });

  test('incomplete teams and missing structure are explained; nothing is written', async () => {
    const r = await seedRoster(sql, { format: 'fixed_team', players: 8, courts: 2, teams: true });
    await expectError(gen(r), 'structure_missing', 422);
    const s = await seedRoster(sql, { format: 'fixed_team', players: 8, courts: 2, teams: true, config: { schedule: { fixedTeam: { kind: 'round_robin' } } } });
    await sql`update tournament_participants set status = 'withdrawn' where id = ${s.p.P01}`;
    const e = await expectError(gen(s), 'team_incomplete', 422);
    expect(e.message).toContain('T1');
    const tooMany = await seedRoster(sql, { format: 'fixed_team', players: 8, courts: 2, teams: true, config: { schedule: { fixedTeam: { kind: 'groups_knockout', groups: 3, advancePerGroup: 1, thirdPlace: false } } } });
    await expectError(gen(tooMany), 'fixed.groups_small', 422);
    for (const x of [r, s, tooMany]) expect(await roundCount(sql, x.tournamentId)).toBe(0);
  });

  test('a fixed-team schedule can be rebuilt only before any match starts', async () => {
    const r = await seedRoster(sql, { format: 'fixed_team', players: 8, courts: 2, teams: true, config: { schedule: { fixedTeam: { kind: 'round_robin' } } } });
    const g = await gen(r);
    const again = await gen(r, { mode: 'regenerate_unplayed' });
    expect(again.rounds.flatMap((x) => x.matches).length).toBe(6);
    const m = again.rounds[0].matches[0].matchId!;
    await submitResult(sql, { actorId: r.owner, matchId: m, score: { a: 0, b: 0, sets: [{ a: 6, b: 3 }, { a: 6, b: 4 }] }, idempotencyKey: key(), expectedVersion: await version(sql, m) });
    await expectError(gen(r, { mode: 'regenerate_unplayed' }), 'schedule_started', 409);
    expect(g.generationId).not.toBe(again.generationId);
  });
});

describe('HTTP routes', () => {
  test('/rounds/preview and /rounds/generate through the edge-function handler', async () => {
    const r = await seedRoster(sql, { format: 'americano', players: 8, courts: 2, config: americano(2) });
    const call = (path: string, body: unknown, user: string) => handleRequest(new Request(`http://local/functions/v1/tournament-ops${path}`, {
      method: 'POST', headers: { authorization: `Bearer user:${user}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
    }), { sql, verifyUser: async (t) => (t.startsWith('user:') ? t.slice(5) : null) });
    const pv = await call('/rounds/preview', { tournamentId: r.tournamentId }, r.assistant);
    expect(pv.status).toBe(200);
    const k = key();
    const body = { tournamentId: r.tournamentId, idempotencyKey: k, expectedRoundCount: 0 };
    expect((await call('/rounds/generate', body, r.assistant)).status).toBe(403);
    const res = await call('/rounds/generate', body, r.owner);
    expect(res.status).toBe(200);
    const data = (await res.json()).data;
    expect(data.rounds.length).toBe(2);
    const replay = await call('/rounds/generate', body, r.owner);
    expect((await replay.json()).data.replayed).toBe(true);
    const missing = await call('/rounds/generate', { tournamentId: r.tournamentId }, r.owner);
    expect(missing.status).toBe(422);
  });
});
