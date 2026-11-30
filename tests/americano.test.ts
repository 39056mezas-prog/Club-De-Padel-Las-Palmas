import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateAmericanoSchedule, validateAmericano, scheduleStats, type AmericanoConfig, type RoundPlan,
} from '../src/engine/index.ts';

const players = (n: number) => Array.from({ length: n }, (_, i) => `P${String(i + 1).padStart(2, '0')}`);
const base: AmericanoConfig = { courts: 4, rounds: 7, partnerRepeats: 'minimize', opponentRepeats: 'minimize', balanceBySkill: false, seed: 'test' };

function assertValidRounds(rounds: RoundPlan[], roster: string[], courts: number) {
  for (const r of rounds) {
    const onCourt = r.matches.flatMap((m) => [...m.sideA, ...m.sideB]);
    assert.equal(new Set(onCourt).size, onCourt.length, `round ${r.round}: player double-booked`);
    assert.ok(r.matches.length <= courts, `round ${r.round}: more matches than courts`);
    const courtsUsed = r.matches.map((m) => m.court);
    assert.equal(new Set(courtsUsed).size, courtsUsed.length, `round ${r.round}: court used twice`);
    const off = r.unavailable ?? [];
    for (const p of [...onCourt, ...r.resting, ...off]) assert.ok(roster.includes(p));
    assert.equal(onCourt.length + r.resting.length + off.length, roster.length, `round ${r.round}: someone missing`);
    assert.ok(off.every((p) => !onCourt.includes(p) && !r.resting.includes(p)));
    assert.ok(r.resting.every((p) => !onCourt.includes(p)));
  }
}

test('16 players / 4 courts / 7 rounds: valid, no partner repeats, everyone plays every round', () => {
  const roster = players(16);
  const res = generateAmericanoSchedule(base, { players: roster, lockedRounds: [] });
  assert.ok(res.ok);
  assertValidRounds(res.value.rounds, roster, 4);
  assert.equal(res.value.stats.maxPartnerRepeat, 1);
  assert.equal(res.value.stats.gamesMin, 7);
  assert.equal(res.value.stats.gamesMax, 7);
});

test('10 players / 2 courts / 5 rounds: 2 rest per round, rests perfectly even', () => {
  const roster = players(10);
  const res = generateAmericanoSchedule({ ...base, courts: 2, rounds: 5 }, { players: roster, lockedRounds: [] });
  assert.ok(res.ok);
  assertValidRounds(res.value.rounds, roster, 2);
  assert.equal(res.value.stats.gamesMin, 4);
  assert.equal(res.value.stats.gamesMax, 4);
  assert.ok(res.warnings.some((w) => w.code === 'americano.resting_players'));
});

test('10 players / 2 courts / 6 rounds: participation differs by at most 1', () => {
  const roster = players(10);
  const res = generateAmericanoSchedule({ ...base, courts: 2, rounds: 6 }, { players: roster, lockedRounds: [] });
  assert.ok(res.ok);
  assert.ok(res.value.stats.gamesMax - res.value.stats.gamesMin <= 1);
  // nobody rests two rounds in a row
  for (let i = 1; i < res.value.rounds.length; i++) {
    const prev = new Set(res.value.rounds[i - 1].resting);
    assert.ok(res.value.rounds[i].resting.every((p) => !prev.has(p)));
  }
});

test('odd count (9 players, 2 courts) works with one rester', () => {
  const roster = players(9);
  const res = generateAmericanoSchedule({ ...base, courts: 2, rounds: 9 }, { players: roster, lockedRounds: [] });
  assert.ok(res.ok);
  assertValidRounds(res.value.rounds, roster, 2);
  assert.equal(res.value.stats.gamesMin, 8);
  assert.equal(res.value.stats.gamesMax, 8);
});

test('impossible constraint is explained, not silently violated', () => {
  const issues = validateAmericano({ ...base, courts: 2, rounds: 10, partnerRepeats: 'forbid' }, 8);
  const e = issues.find((i) => i.code === 'americano.partner_repeat_impossible');
  assert.ok(e && e.suggestion);
  const res = generateAmericanoSchedule({ ...base, courts: 2, rounds: 10, partnerRepeats: 'forbid' }, { players: players(8), lockedRounds: [] });
  assert.equal(res.ok, false);
});

test('fewer than 4 players is rejected', () => {
  const res = generateAmericanoSchedule(base, { players: players(3), lockedRounds: [] });
  assert.equal(res.ok, false);
});

test('regenerating keeps locked rounds byte-identical', () => {
  const roster = players(12);
  const cfg = { ...base, courts: 3, rounds: 6 };
  const first = generateAmericanoSchedule(cfg, { players: roster, lockedRounds: [] });
  assert.ok(first.ok);
  const locked = first.value.rounds.slice(0, 3);
  const regen = generateAmericanoSchedule({ ...cfg, seed: 'other' }, { players: roster, lockedRounds: locked });
  assert.ok(regen.ok);
  assert.deepEqual(regen.value.rounds.slice(0, 3), locked);
  assert.equal(regen.value.rounds.length, 6);
});

test('unavailable player is never scheduled in that round', () => {
  const roster = players(12);
  const res = generateAmericanoSchedule({ ...base, courts: 3, rounds: 4 }, { players: roster, lockedRounds: [], unavailable: { 2: ['P01'] } });
  assert.ok(res.ok);
  const r2 = res.value.rounds[1];
  assert.ok(!r2.matches.some((m) => [...m.sideA, ...m.sideB].includes('P01')));
  assert.ok(r2.unavailable?.includes('P01'));
  assert.ok(!r2.resting.includes('P01'));
});

test('generation is deterministic for the same seed', () => {
  const a = generateAmericanoSchedule(base, { players: players(16), lockedRounds: [] });
  const b = generateAmericanoSchedule(base, { players: players(16), lockedRounds: [] });
  assert.ok(a.ok && b.ok);
  assert.deepEqual(a.value.rounds, b.value.rounds);
});

test('8 players / 2 courts / 7 rounds can be partner-repeat-free', () => {
  const res = generateAmericanoSchedule({ ...base, courts: 2, rounds: 7, iterations: 2000 }, { players: players(8), lockedRounds: [] });
  assert.ok(res.ok);
  assert.equal(scheduleStats(res.value.rounds, players(8)).maxPartnerRepeat, 1);
});
