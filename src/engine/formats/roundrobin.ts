import type { CompetitorId, Issue, Result, RoundPlan } from '../types.ts';
import { err, fail, ok, warn } from '../types.ts';
import { seedOrder } from '../knockout.ts';

/**
 * Circle method: every team plays every other team once. Odd counts get a bye each round.
 * When a round has more matches than courts, it is split into consecutive time slots ("waves"),
 * so a court is never used twice at the same time. Each returned RoundPlan is one time slot;
 * `label` says which round-robin round and wave it belongs to.
 */
export function roundRobin(teams: CompetitorId[], courts: number): Result<RoundPlan[]> {
  if (teams.length < 2) return fail(err('rr.too_few', 'Round robin needs at least 2 teams.'));
  if (courts < 1) return fail(err('rr.no_courts', 'At least 1 court is needed.'));
  if (new Set(teams).size !== teams.length) return fail(err('rr.duplicate', 'A team appears twice.'));
  const list: (CompetitorId | null)[] = teams.slice();
  if (list.length % 2) list.push(null);
  const n = list.length;
  const rounds: RoundPlan[] = [];
  const arr = list.slice();
  const warnings: Issue[] = [];
  let slot = 0;
  for (let r = 0; r < n - 1; r++) {
    const pairs: [CompetitorId, CompetitorId][] = [];
    const bye: CompetitorId[] = [];
    for (let i = 0; i < n / 2; i++) {
      const x = arr[i];
      const y = arr[n - 1 - i];
      if (x && y) pairs.push(r % 2 ? [y, x] : [x, y]);
      else if (x || y) bye.push((x ?? y)!);
    }
    const waves = Math.ceil(pairs.length / courts);
    if (waves > 1 && warnings.length === 0) {
      warnings.push(
        warn('rr.courts_short', `Each round has ${pairs.length} matches but only ${courts} court(s); every round is played in ${waves} time slots.`),
      );
    }
    for (let w = 0; w < waves; w++) {
      const chunk = pairs.slice(w * courts, (w + 1) * courts);
      const playing = new Set(chunk.flat());
      slot++;
      rounds.push({
        round: slot,
        label: waves > 1 ? `Round ${r + 1} · slot ${w + 1}/${waves}` : `Round ${r + 1}`,
        matches: chunk.map(([a, b], i) => ({ court: i + 1, sideA: [a], sideB: [b] })),
        resting: teams.filter((t) => !playing.has(t)),
      });
    }
    arr.splice(1, 0, arr.pop()!); // rotate all but the first
  }
  return ok(rounds, warnings);
}

/** Snake seeding into groups: A1 B1 C1 D1 D2 C2 B2 A2 ... */
export function snakeGroups(seeded: CompetitorId[], groupCount: number): Result<CompetitorId[][]> {
  if (groupCount < 1) return fail(err('groups.count', 'At least one group is needed.'));
  if (seeded.length < groupCount * 2) return fail(err('groups.too_small', `${seeded.length} teams can't fill ${groupCount} groups of at least 2.`));
  const groups: CompetitorId[][] = Array.from({ length: groupCount }, () => []);
  seeded.forEach((t, i) => {
    const row = Math.floor(i / groupCount);
    const col = i % groupCount;
    groups[row % 2 === 0 ? col : groupCount - 1 - col].push(t);
  });
  return ok(groups);
}

/**
 * Orders group qualifiers for the knockout: all group winners first (in group order), then runners-up, etc.
 * Then, if standard seeding would make two teams from the same group meet in the first round,
 * entrants are swapped *within the same tier* (winners with winners, runners-up with runners-up)
 * until no first-round match is an intra-group match. Tiers are preserved, so a group winner never
 * loses its seed advantage.
 * standingsPerGroup[g] = team ids ordered by group position.
 */
export function groupQualifiersToSeeds(standingsPerGroup: CompetitorId[][], perGroup: number): CompetitorId[] {
  const seeds: CompetitorId[] = [];
  const tier: number[] = [];
  for (let pos = 0; pos < perGroup; pos++) {
    const row = standingsPerGroup.map((g) => g[pos]).filter(Boolean);
    seeds.push(...row);
    tier.push(...row.map(() => pos));
  }
  const groupOf = new Map(standingsPerGroup.flatMap((g, i) => g.map((t) => [t, i] as const)));
  return separateGroupsInFirstRound(seeds, tier, groupOf);
}

/** First-round knockout matches (as pairs of 0-based seed indexes) for `count` entrants. Byes omitted. */
function firstRoundSeedPairs(count: number): [number, number][] {
  const size = 2 ** Math.ceil(Math.log2(Math.max(2, count)));
  const order = seedOrder(size);
  const out: [number, number][] = [];
  for (let i = 0; i < size; i += 2) {
    const a = order[i] - 1;
    const b = order[i + 1] - 1;
    if (a < count && b < count) out.push([a, b]);
  }
  return out;
}

export function sameGroupFirstRoundClashes(seeds: CompetitorId[], groupOf: Map<CompetitorId, number>): [CompetitorId, CompetitorId][] {
  return firstRoundSeedPairs(seeds.length)
    .filter(([a, b]) => groupOf.get(seeds[a]) === groupOf.get(seeds[b]))
    .map(([a, b]) => [seeds[a], seeds[b]]);
}

function separateGroupsInFirstRound(seeds: CompetitorId[], tier: number[], groupOf: Map<CompetitorId, number>): CompetitorId[] {
  const s = seeds.slice();
  const pairs = firstRoundSeedPairs(s.length);
  const opponentIdx = new Map<number, number>();
  for (const [a, b] of pairs) {
    opponentIdx.set(a, b);
    opponentIdx.set(b, a);
  }
  const clashAt = (i: number) => opponentIdx.has(i) && groupOf.get(s[i]) === groupOf.get(s[opponentIdx.get(i)!]);
  const clashes = () => pairs.filter(([a]) => clashAt(a)).length;
  for (let guard = 0; guard < s.length * s.length && clashes() > 0; guard++) {
    const [a, b] = pairs.find(([x]) => clashAt(x))!;
    const lower = Math.max(a, b); // move the lower-seeded team
    const before = clashes();
    let swapped = false;
    for (let j = 0; j < s.length && !swapped; j++) {
      if (j === lower || tier[j] !== tier[lower]) continue;
      [s[lower], s[j]] = [s[j], s[lower]];
      if (clashes() < before) swapped = true;
      else [s[lower], s[j]] = [s[j], s[lower]];
    }
    if (!swapped) break; // unavoidable (e.g. only one group); caller can report via sameGroupFirstRoundClashes
  }
  return s;
}
