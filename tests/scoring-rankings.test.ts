import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateScore, computeStandings, qualify, DEFAULT_AMERICANO_RANKING, DEFAULT_TEAM_RANKING, type ConfirmedMatch,
} from '../src/engine/index.ts';

const m = (id: string, round: number, A: string[], B: string[], a: number, b: number, extra: Partial<ConfirmedMatch> = {}): ConfirmedMatch => ({
  id, round, stage: 'qualifying', sideA: A, sideB: B, score: { a, b }, outcome: 'normal', ...extra,
});

test('points_total: must add up to the configured total', () => {
  assert.ok(validateScore({ mode: 'points_total', total: 24 }, { a: 15, b: 9 }).ok);
  const bad = validateScore({ mode: 'points_total', total: 24 }, { a: 15, b: 10 });
  assert.equal(bad.ok, false);
  assert.equal(validateScore({ mode: 'points_total', total: 24 }, { a: -1, b: 25 }).ok, false);
});

test('games: first to 6 with tiebreak at 6-6', () => {
  const cfg = { mode: 'games' as const, target: 6, allowDraw: false };
  assert.ok(validateScore(cfg, { a: 6, b: 4 }).ok);
  assert.ok(validateScore(cfg, { a: 7, b: 6 }).ok);
  assert.equal(validateScore(cfg, { a: 6, b: 6 }).ok, false);
  assert.equal(validateScore(cfg, { a: 8, b: 6 }).ok, false);
});

test('sets: best of 3 with super tiebreak decider', () => {
  const cfg = { mode: 'sets' as const, bestOf: 3 as const, gamesPerSet: 6, tiebreakAt: 6, superTiebreakDecider: true };
  const r = validateScore(cfg, { a: 0, b: 0, sets: [{ a: 6, b: 4 }, { a: 5, b: 7 }, { a: 10, b: 8 }] });
  assert.ok(r.ok);
  assert.deepEqual([r.value.a, r.value.b], [2, 1]);
  assert.equal(validateScore(cfg, { a: 0, b: 0, sets: [{ a: 6, b: 4 }, { a: 6, b: 3 }, { a: 6, b: 1 }] }).ok, false); // extra set
  assert.equal(validateScore(cfg, { a: 0, b: 0, sets: [{ a: 6, b: 4 }, { a: 5, b: 7 }, { a: 10, b: 9 }] }).ok, false); // must win by 2
  assert.equal(validateScore(cfg, { a: 0, b: 0, sets: [{ a: 6, b: 5 }] }).ok, false);
  assert.equal(validateScore(cfg, { a: 0, b: 0, sets: [{ a: 6, b: 4 }] }).ok, false); // incomplete
});

test('americano individual points: each player gets their side score', () => {
  const { standings } = computeStandings(DEFAULT_AMERICANO_RANKING, {
    competitors: ['A', 'B', 'C', 'D'],
    matches: [m('1', 1, ['A', 'B'], ['C', 'D'], 15, 9), m('2', 2, ['A', 'C'], ['B', 'D'], 12, 12), m('3', 3, ['A', 'D'], ['B', 'C'], 10, 14)],
  });
  const by = Object.fromEntries(standings.map((s) => [s.competitor, s]));
  assert.equal(by.A.pointsFor, 37);
  assert.equal(by.B.pointsFor, 15 + 12 + 14);
  assert.equal(by.C.pointsFor, 9 + 12 + 14);
  assert.equal(by.D.pointsFor, 9 + 12 + 10);
  assert.equal(by.A.draws, 1);
  // Total points across players = 4 * 24 * 3 / 2... each match distributes 2*24
  assert.equal(standings.reduce((s, x) => s + x.pointsFor, 0), 3 * 48);
  assert.equal(standings[0].competitor, 'B');
});

test('tie on points resolved by wins, then reported if unresolved', () => {
  // X and Y both 20 points; X has 2 wins, Y 1 win.
  const { standings } = computeStandings(DEFAULT_AMERICANO_RANKING, {
    competitors: ['X', 'Y', 'Z', 'W'],
    matches: [m('1', 1, ['X', 'Z'], ['Y', 'W'], 13, 11), m('2', 2, ['X', 'W'], ['Y', 'Z'], 7, 5), m('3', 3, ['Y', 'Z'], ['X', 'W'], 4, 0)],
  });
  const x = standings.find((s) => s.competitor === 'X')!;
  const y = standings.find((s) => s.competitor === 'Y')!;
  assert.equal(x.pointsFor, 20);
  assert.equal(y.pointsFor, 20);
  assert.ok(x.position < y.position);
  assert.equal(y.decidedBy, 'wins');
});

test('identical records stay tied and block qualification at the cutoff', () => {
  const { standings, warnings } = computeStandings(DEFAULT_AMERICANO_RANKING, {
    competitors: ['A', 'B', 'C', 'D'],
    matches: [m('1', 1, ['A', 'B'], ['C', 'D'], 12, 12)],
  });
  assert.ok(standings.every((s) => s.position === 1 && s.tied));
  assert.ok(warnings.some((w) => w.code === 'rankings.unresolved_tie'));
  const q = qualify(standings, 2);
  assert.equal(q.qualified.length, 0);
  assert.equal(q.cutoffTie.length, 4);
});

test('head-to-head decides tied teams (mini-league among tied only)', () => {
  // T1 and T2 both 2 wins; T1 beat T2 directly.
  const { standings } = computeStandings({ ...DEFAULT_TEAM_RANKING, tiebreakers: ['head_to_head', 'point_diff'] }, {
    competitors: ['T1', 'T2', 'T3', 'T4'],
    matches: [
      m('1', 1, ['T1'], ['T2'], 6, 4), m('2', 1, ['T3'], ['T4'], 6, 0),
      m('3', 2, ['T1'], ['T3'], 0, 6), m('4', 2, ['T2'], ['T4'], 6, 0),
      m('5', 3, ['T1'], ['T4'], 6, 5), m('6', 3, ['T2'], ['T3'], 6, 0),
    ],
  });
  const pos = Object.fromEntries(standings.map((s) => [s.competitor, s.position]));
  // T1, T2, T3 all 2 wins; mini-league: T1 beat T2, T3 beat T1, T2 beat T3 -> h2h tie -> point_diff
  assert.equal(new Set([pos.T1, pos.T2, pos.T3]).size, 3);
  assert.equal(pos.T4, 4);
  const t2 = standings.find((s) => s.competitor === 'T2')!; // diff +2+6+6=14 -> first
  assert.equal(t2.position, 1);
});

test('corrected result recalculates standings (pure recomputation)', () => {
  const before = computeStandings(DEFAULT_AMERICANO_RANKING, { competitors: ['A', 'B', 'C', 'D'], matches: [m('1', 1, ['A', 'B'], ['C', 'D'], 20, 4)] });
  const after = computeStandings(DEFAULT_AMERICANO_RANKING, { competitors: ['A', 'B', 'C', 'D'], matches: [m('1', 1, ['A', 'B'], ['C', 'D'], 4, 20)] });
  assert.equal(before.standings[0].competitor, 'A');
  assert.equal(after.standings[0].competitor, 'C');
});

test('walkover gives the walkover loss ranking points', () => {
  const { standings } = computeStandings({ ...DEFAULT_TEAM_RANKING, rankingPoints: { win: 3, draw: 1, loss: 1, walkoverLoss: 0 } }, {
    competitors: ['T1', 'T2'],
    matches: [m('1', 1, ['T1'], ['T2'], 6, 0, { outcome: 'walkover', walkoverWinner: 'A' })],
  });
  assert.equal(standings[0].rankingPoints, 3);
  assert.equal(standings[1].rankingPoints, 0);
});

test('rest compensation credits average points for rested rounds', () => {
  const { standings } = computeStandings({ ...DEFAULT_AMERICANO_RANKING, restCompensation: 'average_points' }, {
    competitors: ['A', 'B', 'C', 'D', 'E'],
    matches: [m('1', 1, ['A', 'B'], ['C', 'D'], 16, 8)],
    rests: new Map([['E', 1], ['A', 1]]),
  });
  const a = standings.find((s) => s.competitor === 'A')!;
  assert.equal(a.totalPoints, 32);
  assert.equal(standings.find((s) => s.competitor === 'E')!.totalPoints, 0); // no games yet -> no average
});
