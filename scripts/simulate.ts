// End-to-end simulation: Americano 16 players / 4 courts -> top 8 -> balanced pairs -> QF..F -> champion.
// Run: node scripts/simulate.ts
import {
  generateAmericanoSchedule, validateScore, computeStandings, qualify, formKnockoutPairs, buildBracket, recordWinner,
  champion, seededRng, DEFAULT_AMERICANO_RANKING, type ConfirmedMatch, type AmericanoConfig,
} from '../src/engine/index.ts';

const players = Array.from({ length: 16 }, (_, i) => `P${String(i + 1).padStart(2, '0')}`);
const skill = Object.fromEntries(players.map((p, i) => [p, 16 - i])); // P01 strongest
const cfg: AmericanoConfig = { courts: 4, rounds: 7, partnerRepeats: 'minimize', opponentRepeats: 'minimize', balanceBySkill: false, seed: 'demo' };
const scoring = { mode: 'points_total' as const, total: 24 };
const rng = seededRng('results');

const sched = generateAmericanoSchedule(cfg, { players, lockedRounds: [] });
if (!sched.ok) throw new Error(JSON.stringify(sched.issues));
console.log('Schedule stats:', sched.value.stats);

const confirmed: ConfirmedMatch[] = [];
for (const r of sched.value.rounds) {
  r.matches.forEach((m, i) => {
    const sa = skill[m.sideA[0]] + skill[m.sideA[1]];
    const sb = skill[m.sideB[0]] + skill[m.sideB[1]];
    const pA = Math.round(Math.min(23, Math.max(1, 12 + (sa - sb) * 0.5 + (rng() - 0.5) * 8)));
    const v = validateScore(scoring, { a: pA, b: 24 - pA });
    if (!v.ok) throw new Error('invalid score');
    confirmed.push({ id: `r${r.round}c${i + 1}`, round: r.round, stage: 'qualifying', sideA: m.sideA, sideB: m.sideB, score: v.value, outcome: 'normal' });
  });
}
const { standings, warnings } = computeStandings(DEFAULT_AMERICANO_RANKING, { competitors: players, matches: confirmed });
console.log('\nLeaderboard:');
for (const s of standings) console.log(`${String(s.position).padStart(2)}. ${s.competitor}  pts ${s.totalPoints}  W${s.wins} D${s.draws} L${s.losses}  diff ${s.pointDiff}${s.tied ? '  (tied)' : ''}${s.decidedBy && s.decidedBy !== 'unresolved' ? `  [by ${s.decidedBy}]` : ''}`);
warnings.forEach((w) => console.log('WARN', w.message));

const q = qualify(standings, 8);
if (q.cutoffTie.length) { console.log('Cutoff tie, organizer must resolve:', q.cutoffTie); process.exit(0); }
const pairs = formKnockoutPairs(q.qualified, 'balanced');
if (!pairs.ok) throw new Error('pairs');
const pairIds = pairs.value.map((p) => p.join('+'));
console.log('\nKnockout pairs:', pairIds);
const b = buildBracket(pairIds, { thirdPlace: true });
if (!b.ok) throw new Error('bracket');
let br = b.value;
for (;;) {
  const m = br.matches.find((x) => x.sideA && x.sideB && !x.winner);
  if (!m) break;
  const str = (id: string) => id.split('+').reduce((s, p) => s + skill[p], 0);
  const w = str(m.sideA!) + (rng() - 0.5) * 6 > str(m.sideB!) ? m.sideA! : m.sideB!;
  const r = recordWinner(br, m.id, w);
  if (!r.ok) throw new Error(r.issues[0].message);
  br = r.value;
  console.log(`${m.label.padEnd(13)} ${m.sideA} vs ${m.sideB} -> ${w}`);
}
console.log('\nChampion:', champion(br));
