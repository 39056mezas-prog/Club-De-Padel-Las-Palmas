import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateMexicanoRound, computeStandings, DEFAULT_AMERICANO_RANKING, applySubstitution, creditResolver,
  buildBracket, recordWinner, champion, seedOrder, formKnockoutPairs, roundRobin, snakeGroups, groupQualifiersToSeeds,
  nextEligibleFromRanking, nextFromWaitlist, qualify, generateAmericanoSchedule,
  type MexicanoConfig, type RoundPlan, type ConfirmedMatch, type SchedMatch, type Substitution,
} from '../src/engine/index.ts';

const ps = (n: number) => Array.from({ length: n }, (_, i) => `P${String(i + 1).padStart(2, '0')}`);

// ---------- Mexicano ----------

test('Mexicano 12 players / 3 courts: round 2 groups players by standings', () => {
  const cfg: MexicanoConfig = { courts: 3, rounds: 5, pattern: '1+4_vs_2+3', avoidRepeatPartners: true, firstRound: 'registration', seed: 1 };
  const players = ps(12);
  const r1 = generateMexicanoRound(cfg, players, [], [], 1);
  assert.ok(r1.ok);
  // simulate: side A always wins 16-8
  const matches: ConfirmedMatch[] = r1.value.matches.map((m, i) => ({ id: `m${i}`, round: 1, stage: 'qualifying', sideA: m.sideA, sideB: m.sideB, score: { a: 16 + i, b: 8 - i }, outcome: 'normal' }));
  const { standings } = computeStandings(DEFAULT_AMERICANO_RANKING, { competitors: players, matches });
  const ranking = standings.map((s) => s.competitor);
  const r2 = generateMexicanoRound(cfg, players, ranking, [r1.value], 2);
  assert.ok(r2.ok);
  const top4 = new Set(ranking.slice(0, 4));
  const court1 = [...r2.value.matches[0].sideA, ...r2.value.matches[0].sideB];
  assert.ok(court1.every((p) => top4.has(p)), 'court 1 = top 4 of the standings');
  // 1+4 vs 2+3 unless that repeats a partnership
  assert.equal(r2.value.matches.length, 3);
});

test('Mexicano refuses to generate rounds out of order', () => {
  const cfg: MexicanoConfig = { courts: 2, rounds: 4, pattern: '1+4_vs_2+3', avoidRepeatPartners: true, firstRound: 'random', seed: 1 };
  assert.equal(generateMexicanoRound(cfg, ps(8), [], [], 2).ok, false);
});

test('Mexicano first round by skill needs skill levels', () => {
  const cfg: MexicanoConfig = { courts: 2, rounds: 4, pattern: '1+4_vs_2+3', avoidRepeatPartners: true, firstRound: 'skill', seed: 1 };
  assert.equal(generateMexicanoRound(cfg, ps(8), [], [], 1).ok, false);
});

// ---------- Substitutions ----------

const rules = { allowedMethods: ['manual', 'temporary', 'automatic_waitlist', 'automatic_ranking'] as const, allowedPolicies: ['keep_with_original', 'transfer_to_substitute', 'credit_original'] as const };
const sub = (o: Partial<Substitution>): Substitution => ({ id: 's1', out: 'P01', in: 'S1', method: 'manual', policy: 'keep_with_original', fromRound: 3, reason: 'injury', at: '2026-10-25T10:00:00Z', by: 'org', ...o });

function scheduleFrom(rounds: RoundPlan[], playedUpTo: number): SchedMatch[] {
  return rounds.flatMap((r) => r.matches.map((m, i) => ({ id: `r${r.round}m${i}`, round: r.round, status: r.round <= playedUpTo ? 'completed' as const : 'scheduled' as const, sideA: m.sideA, sideB: m.sideB })));
}

test('withdrawal halfway: only unplayed matches change, played results untouched', () => {
  const gen = generateAmericanoSchedule({ courts: 3, rounds: 6, partnerRepeats: 'minimize', opponentRepeats: 'minimize', balanceBySkill: false, seed: 'w' }, { players: ps(12), lockedRounds: [] });
  assert.ok(gen.ok);
  const sched = scheduleFrom(gen.value.rounds, 3);
  const res = applySubstitution(sched, sub({ fromRound: 4 }), { allowedMethods: [...rules.allowedMethods], allowedPolicies: [...rules.allowedPolicies] });
  assert.ok(res.ok);
  for (const m of res.value.matches) {
    const all = [...m.sideA, ...m.sideB];
    if (m.round <= 3) assert.deepEqual(m, sched.find((x) => x.id === m.id));
    else assert.ok(!all.includes('P01'));
  }
  assert.equal(res.value.affected.length, 3); // P01 plays every round with 12/3
});

test('substitution touching a completed match is refused with explanation', () => {
  const sched: SchedMatch[] = [{ id: 'x', round: 3, status: 'completed', sideA: ['P01', 'P02'], sideB: ['P03', 'P04'] }];
  const res = applySubstitution(sched, sub({ fromRound: 3 }), { allowedMethods: ['manual'], allowedPolicies: ['keep_with_original'] });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.issues[0].code, 'sub.touches_played_match');
});

test('substitute already playing that round is refused', () => {
  const sched: SchedMatch[] = [
    { id: 'a', round: 4, status: 'scheduled', sideA: ['P01', 'P02'], sideB: ['P03', 'P04'] },
    { id: 'b', round: 4, status: 'scheduled', sideA: ['S1', 'P06'], sideB: ['P07', 'P08'] },
  ];
  const res = applySubstitution(sched, sub({ fromRound: 4 }), { allowedMethods: ['manual'], allowedPolicies: ['keep_with_original'] });
  assert.equal(res.ok, false);
});

test('disallowed method is refused', () => {
  const res = applySubstitution([], sub({ method: 'temporary', toRound: 4 }), { allowedMethods: ['manual'], allowedPolicies: ['keep_with_original'] });
  assert.equal(res.ok, false);
});

test('credit policies: keep, transfer, credit_original (temporary)', () => {
  const matches: ConfirmedMatch[] = [
    { id: '1', round: 1, stage: 'qualifying', sideA: ['P01', 'P02'], sideB: ['P03', 'P04'], score: { a: 20, b: 4 }, outcome: 'normal' },
    { id: '2', round: 2, stage: 'qualifying', sideA: ['S1', 'P02'], sideB: ['P03', 'P04'], score: { a: 10, b: 14 }, outcome: 'normal' },
  ];
  const pts = (subs: Substitution[]) => {
    const { standings } = computeStandings(DEFAULT_AMERICANO_RANKING, { competitors: ['P01', 'P02', 'P03', 'P04', 'S1'], matches, credit: creditResolver(subs) });
    return Object.fromEntries(standings.map((s) => [s.competitor, s.pointsFor]));
  };
  const keep = pts([sub({ fromRound: 2, policy: 'keep_with_original' })]);
  assert.equal(keep.P01, 20);
  assert.equal(keep.S1, 10);
  const transfer = pts([sub({ fromRound: 2, policy: 'transfer_to_substitute' })]);
  assert.equal(transfer.S1, 30);
  assert.equal(transfer.P01, 0);
  const temp = pts([sub({ fromRound: 2, toRound: 2, method: 'temporary', policy: 'credit_original' })]);
  assert.equal(temp.P01, 30);
  assert.equal(temp.S1, 0);
});

test('automatic replacement picks next eligible from ranking / waitlist', () => {
  const { standings } = computeStandings(DEFAULT_AMERICANO_RANKING, {
    competitors: ['A', 'B', 'C', 'D', 'E'],
    matches: [{ id: '1', round: 1, stage: 'qualifying', sideA: ['A', 'B'], sideB: ['C', 'D'], score: { a: 15, b: 9 }, outcome: 'normal' }],
  });
  const q = qualify(standings, 2);
  assert.deepEqual(q.qualified.sort(), ['A', 'B']);
  // A withdraws before the semi: next eligible excluding already qualified + A
  const next = nextEligibleFromRanking(standings, new Set(['A', 'B']));
  assert.ok(next === 'C' || next === 'D');
  assert.equal(nextFromWaitlist([{ player: 'W2', position: 2, available: true }, { player: 'W1', position: 1, available: false }]), 'W2');
});

// ---------- Knockout ----------

test('seed order keeps top seeds apart', () => {
  assert.deepEqual(seedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
});

test('16 fixed teams: groups -> QF -> champion with automatic advancement', () => {
  const teams = Array.from({ length: 16 }, (_, i) => `T${i + 1}`);
  const groups = snakeGroups(teams, 4);
  assert.ok(groups.ok);
  assert.deepEqual(groups.value[0], ['T1', 'T8', 'T9', 'T16']);
  for (const g of groups.value) {
    const rr = roundRobin(g, 2);
    assert.ok(rr.ok);
    assert.equal(rr.value.length, 3);
    const pairs = rr.value.flatMap((r) => r.matches.map((m) => [m.sideA[0], m.sideB[0]].sort().join('-')));
    assert.equal(new Set(pairs).size, 6, 'each pair meets exactly once');
  }
  // top 2 from each group by seed (pretend seeds hold)
  const seeds = groupQualifiersToSeeds(groups.value.map((g) => g.slice()), 2);
  const b = buildBracket(seeds, { thirdPlace: true });
  assert.ok(b.ok);
  // same-group teams don't meet in QF
  const groupOf = new Map(groups.value.flatMap((g, i) => g.map((t) => [t, i])));
  for (const m of b.value.matches.filter((x) => x.roundIndex === 0)) assert.notEqual(groupOf.get(m.sideA!), groupOf.get(m.sideB!));
  // play it out: lower team number wins
  let br = b.value;
  for (let guard = 0; guard < 20; guard++) {
    const ready = br.matches.find((m) => m.sideA && m.sideB && !m.winner);
    if (!ready) break;
    const w = Number(ready.sideA!.slice(1)) < Number(ready.sideB!.slice(1)) ? ready.sideA! : ready.sideB!;
    const r = recordWinner(br, ready.id, w);
    assert.ok(r.ok);
    br = r.value;
  }
  assert.equal(champion(br), 'T1');
  assert.ok(br.matches.find((m) => m.id === '3P')!.winner);
});

test('bracket with byes: 6 entrants, top 2 seeds get byes', () => {
  const b = buildBracket(['S1', 'S2', 'S3', 'S4', 'S5', 'S6'], { thirdPlace: false });
  assert.ok(b.ok);
  const byes = b.value.matches.filter((m) => m.bye);
  assert.deepEqual(byes.map((m) => m.winner).sort(), ['S1', 'S2']);
  const semis = b.value.matches.filter((m) => m.label === 'Semifinal');
  assert.ok(semis.some((m) => m.sideA === 'S1'));
});

test('correcting a result is blocked if a later match was already played', () => {
  let b = buildBracket(['A', 'B', 'C', 'D'], { thirdPlace: false });
  assert.ok(b.ok);
  let br = b.value;
  br = (recordWinner(br, 'R1-M1', 'A') as any).value;
  br = (recordWinner(br, 'R1-M2', 'B') as any).value;
  br = (recordWinner(br, 'F', 'A') as any).value;
  const fix = recordWinner(br, 'R1-M1', 'D');
  assert.equal(fix.ok, false);
  // before the final is played, the correction propagates
  b = buildBracket(['A', 'B', 'C', 'D'], { thirdPlace: false });
  assert.ok(b.ok);
  br = (recordWinner(b.value, 'R1-M1', 'A') as any).value;
  const fixed = recordWinner(br, 'R1-M1', 'D');
  assert.ok(fixed.ok);
  assert.equal(fixed.value.matches.find((m) => m.id === 'F')!.sideA, 'D');
});

test('americano top 8 -> balanced pairs 1+8, 2+7, 3+6, 4+5', () => {
  const r = formKnockoutPairs(ps(8), 'balanced');
  assert.ok(r.ok);
  assert.deepEqual(r.value[0], ['P01', 'P08']);
  assert.deepEqual(r.value[3], ['P04', 'P05']);
  const bad = formKnockoutPairs(ps(4), 'manual', [['P01', 'P02'], ['P01', 'P03']]);
  assert.equal(bad.ok, false);
});
