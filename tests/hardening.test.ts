// Phase B hardening: scenarios from the review that were untested (features added where missing).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateAmericanoSchedule, generateMexicanoRound, computeStandings, qualify, resolveCutoffTie, formKnockoutPairs,
  buildBracket, recordWinner, champion, applySubstitution, creditResolver, validateFixedTeam, planFixedTeam,
  knockoutFromGroups, seedTeams, validateRankingConfig, DEFAULT_AMERICANO_RANKING, DEFAULT_TEAM_RANKING, historyFrom,
  type AmericanoConfig, type ConfirmedMatch, type RoundPlan, type SchedMatch, type MexicanoConfig, type RankingConfig,
} from '../src/engine/index.ts';

const ps = (n: number) => Array.from({ length: n }, (_, i) => `P${String(i + 1).padStart(2, '0')}`);
const cfgA = (courts: number, rounds: number): AmericanoConfig => ({ courts, rounds, partnerRepeats: 'minimize', opponentRepeats: 'minimize', balanceBySkill: false, seed: 'h' });
const cm = (id: string, round: number, A: string[], B: string[], a: number, b: number): ConfirmedMatch => ({ id, round, stage: 'qualifying', sideA: A, sideB: B, score: { a, b }, outcome: 'normal' });

function noDoubleBooking(rounds: RoundPlan[]) {
  for (const r of rounds) {
    const on = r.matches.flatMap((m) => [...m.sideA, ...m.sideB]);
    assert.equal(new Set(on).size, on.length);
  }
}

// ---------- odd counts ----------

for (const [n, courts, rounds] of [[5, 1, 5], [6, 1, 6], [7, 1, 7], [11, 3, 11], [14, 4, 7]] as const) {
  test(`odd/uneven count: ${n} players, ${courts} court(s), ${rounds} rounds stays fair`, () => {
    const s = generateAmericanoSchedule(cfgA(courts, rounds), { players: ps(n), lockedRounds: [] });
    assert.ok(s.ok);
    noDoubleBooking(s.value.rounds);
    const perRound = Math.min(courts, Math.floor(n / 4)) * 4;
    assert.ok(s.value.stats.gamesMax - s.value.stats.gamesMin <= 1, `games ${s.value.stats.gamesMin}-${s.value.stats.gamesMax}`);
    // total appearances are exactly what the courts allow
    const h = historyFrom(s.value.rounds);
    assert.equal([...h.games.values()].reduce((a, b) => a + b, 0), perRound * rounds);
  });
}

// ---------- unequal participation & rest compensation ----------

test('rest compensation: none / average / fixed, and matches played always reported', () => {
  const matches = [cm('1', 1, ['A', 'B'], ['C', 'D'], 16, 8)];
  const rests = new Map([['E', 1], ['A', 1]]);
  const run = (c: Partial<RankingConfig>) =>
    Object.fromEntries(computeStandings({ ...DEFAULT_AMERICANO_RANKING, ...c }, { competitors: ['A', 'B', 'C', 'D', 'E'], matches, rests }).standings.map((s) => [s.competitor, s]));
  assert.equal(run({}).A.totalPoints, 16);
  assert.equal(run({ restCompensation: 'average_points' }).A.totalPoints, 32);
  assert.equal(run({ restCompensation: 'fixed_points', restFixedPoints: 12 }).E.totalPoints, 12);
  assert.equal(run({}).E.played, 0);
  assert.equal(run({}).A.rests, 1);
  assert.ok(validateRankingConfig({ ...DEFAULT_AMERICANO_RANKING, restCompensation: 'fixed_points' }).some((i) => i.severity === 'error'));
});

test('average points per match does not trigger the unequal-participation warning', () => {
  const { warnings } = computeStandings({ ...DEFAULT_AMERICANO_RANKING, primary: 'avg_points' }, {
    competitors: ['A', 'B', 'C', 'D', 'E'],
    matches: [cm('1', 1, ['A', 'B'], ['C', 'D'], 13, 11), cm('2', 2, ['A', 'E'], ['B', 'C'], 13, 11)],
  });
  assert.ok(!warnings.some((w) => w.code === 'rankings.unequal_participation'));
});

// ---------- tied cutoff ----------

test('tied qualification cutoff: blocked, then resolved by manual choice, random draw or decider', () => {
  // E and F tied for the 4th (last) spot with identical records.
  const matches = [
    cm('1', 1, ['A', 'B'], ['E', 'G'], 20, 4), cm('2', 1, ['C', 'D'], ['F', 'H'], 20, 4),
  ];
  const { standings } = computeStandings({ ...DEFAULT_AMERICANO_RANKING, tiebreakers: ['point_diff'] }, { competitors: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], matches });
  const q = qualify(standings, 6);
  assert.equal(q.qualified.length, 4);
  assert.equal(q.cutoffTie.length, 4); // E, F, G, H all 4 pts, -16
  const manual = resolveCutoffTie(q, 6, { method: 'manual', chosen: ['E', 'H'] });
  assert.ok(manual.ok && manual.value.kind === 'resolved');
  assert.equal(manual.value.qualified.length, 6);
  assert.equal(resolveCutoffTie(q, 6, { method: 'manual', chosen: ['E'] }).ok, false);
  assert.equal(resolveCutoffTie(q, 6, { method: 'manual', chosen: ['A', 'E'] }).ok, false);
  const r1 = resolveCutoffTie(q, 6, { method: 'random_draw', seed: 'audit-123' });
  const r2 = resolveCutoffTie(q, 6, { method: 'random_draw', seed: 'audit-123' });
  assert.ok(r1.ok && r2.ok);
  assert.deepEqual(r1.value, r2.value, 'random draw is reproducible from its recorded seed');
  const d = resolveCutoffTie(q, 6, { method: 'decider' });
  assert.ok(d.ok && d.value.kind === 'needs_decider' && d.value.spots === 2);
});

// ---------- knockout pairs ----------

test('pair policies: balanced, top-with-top, manual; odd count explained', () => {
  const b = formKnockoutPairs(ps(8), 'balanced');
  const t = formKnockoutPairs(ps(8), 'top_with_top');
  assert.ok(b.ok && t.ok);
  assert.deepEqual(b.value.map((p) => p.join('+')), ['P01+P08', 'P02+P07', 'P03+P06', 'P04+P05']);
  assert.deepEqual(t.value.map((p) => p.join('+')), ['P01+P02', 'P03+P04', 'P05+P06', 'P07+P08']);
  const odd = formKnockoutPairs(ps(7), 'balanced');
  assert.equal(odd.ok, false);
  if (!odd.ok) {
    assert.equal(odd.issues[0].code, 'ko.pairs_odd');
    assert.match(odd.issues[0].suggestion!, /6 or 8/);
  }
  // 6 qualifiers -> 3 pairs -> bracket of 4 with a bye for the top pair
  const six = formKnockoutPairs(ps(6), 'balanced');
  assert.ok(six.ok);
  const br = buildBracket(six.value.map((p) => p.join('+')), { thirdPlace: false });
  assert.ok(br.ok);
  assert.equal(br.value.matches.find((m) => m.bye)!.winner, 'P01+P06');
});

test('3 entrants with a third-place match: the semifinal loser takes third without a phantom match', () => {
  const b = buildBracket(['A', 'B', 'C'], { thirdPlace: true });
  assert.ok(b.ok);
  let br = b.value;
  const semi = br.matches.find((m) => m.sideA && m.sideB && !m.winner)!;
  br = (recordWinner(br, semi.id, semi.sideA!) as any).value;
  const third = br.matches.find((m) => m.id === '3P')!;
  assert.ok(third.bye);
  assert.equal(third.winner, semi.sideB);
  br = (recordWinner(br, 'F', 'A') as any).value;
  assert.equal(champion(br), 'A');
});

// ---------- regeneration after substitution ----------

test('withdrawal after round 3: replacement plays, locked rounds unchanged, regenerated rounds fair', () => {
  const roster = ps(12);
  const cfg = cfgA(3, 6);
  const s = generateAmericanoSchedule(cfg, { players: roster, lockedRounds: [] });
  assert.ok(s.ok);
  const locked = s.value.rounds.slice(0, 3);
  const newRoster = roster.filter((p) => p !== 'P05').concat('SUB');
  const regen = generateAmericanoSchedule(cfg, { players: newRoster, lockedRounds: locked });
  assert.ok(regen.ok);
  assert.deepEqual(regen.value.rounds.slice(0, 3), locked);
  for (const r of regen.value.rounds.slice(3)) {
    const on = r.matches.flatMap((m) => [...m.sideA, ...m.sideB]);
    assert.ok(!on.includes('P05'));
    assert.ok(on.includes('SUB'));
  }
  noDoubleBooking(regen.value.rounds);
});

test('Mexicano: substitute joins mid-event at the bottom of the ranking and is scheduled', () => {
  const cfg: MexicanoConfig = { courts: 2, rounds: 3, pattern: '1+4_vs_2+3', avoidRepeatPartners: true, firstRound: 'registration', seed: 2 };
  const r1 = generateMexicanoRound(cfg, ps(8), [], [], 1);
  assert.ok(r1.ok);
  const players = ps(8).filter((p) => p !== 'P01').concat('SUB');
  const ranking = ps(8); // SUB not in ranking
  const r2 = generateMexicanoRound(cfg, players, ranking, [r1.value], 2);
  assert.ok(r2.ok);
  const lastCourt = r2.value.matches[r2.value.matches.length - 1];
  assert.ok([...lastCourt.sideA, ...lastCourt.sideB].includes('SUB'));
});

test('substitution in a fixed-team event swaps the player in the team match (match_participants level)', () => {
  // sides as players, as stored in match_participants for team events
  const sched: SchedMatch[] = [
    { id: 'g1', round: 1, status: 'completed', sideA: ['A1', 'A2'], sideB: ['B1', 'B2'] },
    { id: 'g2', round: 2, status: 'scheduled', sideA: ['A1', 'A2'], sideB: ['C1', 'C2'] },
  ];
  const r = applySubstitution(sched, { id: 's', out: 'A2', in: 'A3', method: 'manual', policy: 'keep_with_original', fromRound: 2, reason: 'injury', at: 't', by: 'u' }, { allowedMethods: ['manual'], allowedPolicies: ['keep_with_original'] });
  assert.ok(r.ok);
  assert.deepEqual(r.value.matches[0], sched[0]);
  assert.deepEqual(r.value.matches[1].sideA, ['A1', 'A3']);
});

test('credit chains: A replaced by B (transfer), B replaced by C (transfer) -> C owns all', () => {
  const credit = creditResolver([
    { id: '1', out: 'A', in: 'B', method: 'manual', policy: 'transfer_to_substitute', fromRound: 2, reason: 'x', at: 't', by: 'u' },
    { id: '2', out: 'B', in: 'C', method: 'manual', policy: 'transfer_to_substitute', fromRound: 3, reason: 'x', at: 't', by: 'u' },
  ]);
  assert.equal(credit('A', 1), 'C');
  assert.equal(credit('B', 2), 'C');
  assert.equal(credit('C', 3), 'C');
});

// ---------- reproducibility ----------

test('standings are reproducible from (stored config, confirmed results) after the config changes', () => {
  const matches = [cm('1', 1, ['A', 'B'], ['C', 'D'], 13, 11), cm('2', 2, ['A', 'C'], ['B', 'D'], 10, 14)];
  const v1 = structuredClone(DEFAULT_AMERICANO_RANKING);
  const snapshot = JSON.stringify(computeStandings(v1, { competitors: ['A', 'B', 'C', 'D'], matches }).standings);
  const v2 = { ...v1, primary: 'wins' as const }; // organizer changes the rules later
  const now = JSON.stringify(computeStandings(v2, { competitors: ['A', 'B', 'C', 'D'], matches }).standings);
  const replay = JSON.stringify(computeStandings(JSON.parse(JSON.stringify(v1)), { competitors: ['A', 'B', 'C', 'D'], matches }).standings);
  assert.equal(replay, snapshot);
  assert.notEqual(now, snapshot);
});

// ---------- fixed-team structures ----------

const teams = (n: number) => Array.from({ length: n }, (_, i) => `T${i + 1}`);

test('fixed teams: true single elimination (no groups), 16 teams -> R16..F', () => {
  const p = planFixedTeam({ kind: 'single_elimination', thirdPlace: true }, teams(16), 4);
  assert.ok(p.ok && p.value.kind === 'single_elimination');
  const labels = new Set(p.value.bracket.matches.map((m) => m.label));
  assert.deepEqual([...labels], ['Round of 16', 'Quarterfinal', 'Semifinal', 'Final', 'Third place']);
});

test('fixed teams: single elimination with 10 teams gives 6 byes to the top seeds', () => {
  const p = planFixedTeam({ kind: 'single_elimination', thirdPlace: false }, teams(10), 4);
  assert.ok(p.ok && p.value.kind === 'single_elimination');
  const byes = p.value.bracket.matches.filter((m) => m.bye).map((m) => m.winner);
  assert.deepEqual(byes.sort(), ['T1', 'T2', 'T3', 'T4', 'T5', 'T6']);
  assert.ok(p.warnings.some((w) => w.code === 'fixed.byes'));
});

test('fixed teams: pure round robin decides by table (no knockout), double round reverses sides', () => {
  const p = planFixedTeam({ kind: 'round_robin', doubleRound: true }, teams(5), 2);
  assert.ok(p.ok && p.value.kind === 'round_robin');
  const pairs = p.value.rounds.flatMap((r) => r.matches.map((m) => `${m.sideA[0]}>${m.sideB[0]}`));
  assert.equal(pairs.length, 20);
  assert.equal(new Set(pairs).size, 20, 'each ordered pairing exactly once');
});

test('fixed teams: 16 teams, 4 groups, top 2 -> QF; groups play simultaneously on separate courts', () => {
  const p = planFixedTeam({ kind: 'groups_knockout', groups: 4, advancePerGroup: 2, thirdPlace: true }, teams(16), 8);
  assert.ok(p.ok && p.value.kind === 'groups_knockout');
  assert.equal(p.value.knockoutEntrants, 8);
  const slot1Courts = p.value.groups.flatMap((g) => g.rounds[0].matches.map((m) => m.court));
  assert.equal(new Set(slot1Courts).size, slot1Courts.length);
  // play groups: lower team number wins everything
  const groupStandings = p.value.groups.map((g) => {
    const ms = g.rounds.flatMap((r) => r.matches.map((m, i) => {
      const aWins = Number(m.sideA[0].slice(1)) < Number(m.sideB[0].slice(1));
      return { id: `${g.label}${r.round}-${i}`, round: r.round, stage: 'qualifying' as const, sideA: m.sideA, sideB: m.sideB, score: { a: aWins ? 6 : 2, b: aWins ? 2 : 6 }, outcome: 'normal' as const };
    }));
    return computeStandings(DEFAULT_TEAM_RANKING, { competitors: g.teams, matches: ms }).standings;
  });
  const ko = knockoutFromGroups(groupStandings, 2, true);
  assert.ok(ko.ok);
  assert.equal(ko.value.bracket.matches.filter((m) => m.label === 'Quarterfinal').length, 4);
  assert.equal(ko.warnings.length, 0);
});

test('fixed teams: invalid structures are explained', () => {
  assert.ok(validateFixedTeam({ kind: 'groups_knockout', groups: 4, advancePerGroup: 4, thirdPlace: false }, 16, 4).some((i) => i.code === 'fixed.advance'));
  assert.ok(validateFixedTeam({ kind: 'groups_knockout', groups: 5, advancePerGroup: 1, thirdPlace: false }, 8, 4).some((i) => i.code === 'fixed.groups_small'));
  assert.ok(validateFixedTeam({ kind: 'single_elimination', thirdPlace: true }, 3, 2).some((i) => i.code === 'fixed.third_place'));
  assert.equal(planFixedTeam({ kind: 'round_robin' }, ['T1'], 1).ok, false);
});

test('fixed teams: knockout refuses to build while a group cutoff is tied', () => {
  const st = computeStandings(DEFAULT_TEAM_RANKING, { competitors: ['T1', 'T2', 'T3'], matches: [] }).standings;
  const ko = knockoutFromGroups([st, st.map((s) => ({ ...s, competitor: s.competitor + 'b' }))], 1, false);
  assert.equal(ko.ok, false);
});

test('seeding: random is reproducible; manual must list every team once', () => {
  const a = seedTeams(teams(8), 'random', 'x');
  const b = seedTeams(teams(8), 'random', 'x');
  assert.ok(a.ok && b.ok);
  assert.deepEqual(a.value, b.value);
  assert.equal(seedTeams(teams(3), 'manual', 'x', ['T1', 'T1', 'T2']).ok, false);
});
