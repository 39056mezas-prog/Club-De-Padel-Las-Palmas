// Regression tests for defects found in the Phase B review.
// Each test was written to FAIL against the original engine, then the engine was fixed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateScore, snakeGroups, groupQualifiersToSeeds, buildBracket, roundRobin,
  generateAmericanoSchedule, computeStandings, DEFAULT_AMERICANO_RANKING, historyFrom,
  type AmericanoConfig, type ConfirmedMatch,
} from '../src/engine/index.ts';

const ps = (n: number) => Array.from({ length: n }, (_, i) => `P${String(i + 1).padStart(2, '0')}`);

test('D1: a knockout match cannot end in a draw (12-12 in a 24-point final)', () => {
  const r = validateScore({ mode: 'points_total', total: 24 }, { a: 12, b: 12 }, { requireWinner: true });
  assert.equal(r.ok, false);
  // qualifying rounds still allow it
  assert.ok(validateScore({ mode: 'points_total', total: 24 }, { a: 12, b: 12 }).ok);
});

test('D2: 3 groups, top 2 each -> no same-group meeting in the first knockout round', () => {
  const teams = Array.from({ length: 12 }, (_, i) => `T${i + 1}`);
  const g = snakeGroups(teams, 3);
  assert.ok(g.ok);
  const seeds = groupQualifiersToSeeds(g.value, 2);
  const b = buildBracket(seeds, { thirdPlace: false });
  assert.ok(b.ok);
  const groupOf = new Map(g.value.flatMap((grp, i) => grp.map((t) => [t, i])));
  for (const m of b.value.matches.filter((x) => x.roundIndex === 0 && !x.bye)) {
    assert.notEqual(groupOf.get(m.sideA!), groupOf.get(m.sideB!), `${m.id}: ${m.sideA} vs ${m.sideB} are from the same group`);
  }
});

test('D3: round robin with fewer courts than matches never puts two matches on one court at the same time', () => {
  const rr = roundRobin(Array.from({ length: 8 }, (_, i) => `T${i + 1}`), 2); // 4 matches per round, 2 courts
  assert.ok(rr.ok);
  for (const r of rr.value) {
    const courts = r.matches.map((m) => m.court);
    assert.equal(new Set(courts).size, courts.length, `round ${r.round} reuses a court`);
    const teams = r.matches.flatMap((m) => [...m.sideA, ...m.sideB]);
    assert.equal(new Set(teams).size, teams.length);
  }
  // still a complete round robin: 28 distinct pairings
  const pairs = rr.value.flatMap((r) => r.matches.map((m) => [m.sideA[0], m.sideB[0]].sort().join('-')));
  assert.equal(pairs.length, 28);
  assert.equal(new Set(pairs).size, 28);
});

test('D4: being unavailable (late arrival) is not a rest and earns no rest compensation', () => {
  const cfg: AmericanoConfig = { courts: 2, rounds: 2, partnerRepeats: 'minimize', opponentRepeats: 'minimize', balanceBySkill: false, seed: 'd4' };
  const s = generateAmericanoSchedule(cfg, { players: ps(9), lockedRounds: [], unavailable: { 1: ['P09'] } });
  assert.ok(s.ok);
  const r1 = s.value.rounds[0];
  assert.ok(!r1.resting.includes('P09'), 'P09 was unavailable, not resting');
  assert.deepEqual(r1.unavailable, ['P09']);
  const h = historyFrom(s.value.rounds);
  assert.equal(h.rests.get('P09') ?? 0, 0);
});

test('D5: total points with unequal participation is flagged as disadvantaging players with fewer matches', () => {
  const m = (id: string, A: string[], B: string[], a: number, b: number): ConfirmedMatch => ({ id, round: 1, stage: 'qualifying', sideA: A, sideB: B, score: { a, b }, outcome: 'normal' });
  const { warnings } = computeStandings(DEFAULT_AMERICANO_RANKING, {
    competitors: ['A', 'B', 'C', 'D', 'E'],
    matches: [m('1', ['A', 'B'], ['C', 'D'], 13, 11), m('2', ['A', 'E'], ['B', 'C'], 13, 11)],
  });
  assert.ok(warnings.some((w) => w.code === 'rankings.unequal_participation'));
});
