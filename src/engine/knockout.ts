import type { CompetitorId, Issue, Result } from './types.ts';
import { err, fail, ok, warn } from './types.ts';

/** Standard seeding order so seeds 1 and 2 can only meet in the final. size must be a power of 2. */
export function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}

export type SlotSource =
  | { kind: 'entrant'; seed: number; entrant: CompetitorId | null } // null = bye
  | { kind: 'winner'; of: string }
  | { kind: 'loser'; of: string };

export interface BracketMatch {
  id: string; // e.g. "R1-M1", "F", "3P"
  roundIndex: number; // 0 = first round
  label: string; // "Quarterfinal", "Semifinal", ...
  a: SlotSource;
  b: SlotSource;
  /** Resolved competitors (null until known). */
  sideA: CompetitorId | null;
  sideB: CompetitorId | null;
  winner: CompetitorId | null;
  bye: boolean;
}

export interface Bracket {
  size: number;
  matches: BracketMatch[];
  thirdPlace: boolean;
}

const roundLabel = (matchesInRound: number) =>
  matchesInRound === 1 ? 'Final' : matchesInRound === 2 ? 'Semifinal' : matchesInRound === 4 ? 'Quarterfinal' : `Round of ${matchesInRound * 2}`;

/** entrants are ordered by seed (index 0 = seed 1). Byes go to the top seeds. */
export function buildBracket(entrants: CompetitorId[], opts: { thirdPlace: boolean }): Result<Bracket> {
  if (entrants.length < 2) return fail(err('ko.too_few', 'A knockout needs at least 2 entrants.'));
  if (new Set(entrants).size !== entrants.length) return fail(err('ko.duplicate', 'An entrant appears twice in the bracket.'));
  const size = 2 ** Math.ceil(Math.log2(entrants.length));
  const order = seedOrder(size);
  const matches: BracketMatch[] = [];
  const rounds = Math.log2(size);
  let prev: string[] = [];
  for (let r = 0; r < rounds; r++) {
    const count = size / 2 ** (r + 1);
    const ids: string[] = [];
    for (let i = 0; i < count; i++) {
      const id = count === 1 ? 'F' : `R${r + 1}-M${i + 1}`;
      ids.push(id);
      let a: SlotSource;
      let b: SlotSource;
      if (r === 0) {
        const sa = order[i * 2];
        const sb = order[i * 2 + 1];
        a = { kind: 'entrant', seed: sa, entrant: entrants[sa - 1] ?? null };
        b = { kind: 'entrant', seed: sb, entrant: entrants[sb - 1] ?? null };
      } else {
        a = { kind: 'winner', of: prev[i * 2] };
        b = { kind: 'winner', of: prev[i * 2 + 1] };
      }
      matches.push({ id, roundIndex: r, label: roundLabel(count), a, b, sideA: null, sideB: null, winner: null, bye: false });
    }
    prev = ids;
  }
  const thirdPlace = opts.thirdPlace && size >= 4;
  if (thirdPlace) {
    const semis = matches.filter((m) => m.roundIndex === rounds - 2);
    matches.push({
      id: '3P', roundIndex: rounds - 1, label: 'Third place', a: { kind: 'loser', of: semis[0].id }, b: { kind: 'loser', of: semis[1].id },
      sideA: null, sideB: null, winner: null, bye: false,
    });
  }
  return ok(propagate({ size, matches, thirdPlace }));
}

function loserOf(m: BracketMatch): CompetitorId | null {
  if (!m.winner || m.bye) return null;
  return m.winner === m.sideA ? m.sideB : m.sideA;
}

/** Recomputes resolved sides and auto-advances byes. Pure. */
function propagate(b: Bracket): Bracket {
  const byId = new Map(b.matches.map((m) => [m.id, { ...m }]));
  const resolveSlot = (s: SlotSource): CompetitorId | null | undefined => {
    if (s.kind === 'entrant') return s.entrant;
    const src = byId.get(s.of)!;
    if (s.kind === 'winner') return src.winner ?? undefined;
    return src.bye ? null : (loserOf(src) ?? undefined);
  };
  for (const m of [...byId.values()].sort((x, y) => x.roundIndex - y.roundIndex || (x.id === '3P' ? 1 : -1))) {
    const a = resolveSlot(m.a);
    const bb = resolveSlot(m.b);
    m.sideA = a ?? null;
    m.sideB = bb ?? null;
    // a bye: one side is definitively empty (null, not undefined=pending)
    if (a !== undefined && bb !== undefined && (a === null) !== (bb === null)) {
      m.bye = true;
      m.winner = a ?? bb!;
    } else if (m.bye) {
      m.bye = false;
      m.winner = null;
    }
    if (m.winner && m.winner !== m.sideA && m.winner !== m.sideB) m.winner = null; // stale after a correction
  }
  return { ...b, matches: b.matches.map((m) => byId.get(m.id)!) };
}

/** Records a winner and advances. Changing a winner is refused if a later match that depends on it has been played. */
export function recordWinner(b: Bracket, matchId: string, winner: CompetitorId): Result<Bracket> {
  const m = b.matches.find((x) => x.id === matchId);
  if (!m) return fail(err('ko.no_match', `Unknown bracket match ${matchId}.`));
  if (m.bye) return fail(err('ko.bye', `${matchId} is a bye; nothing to record.`));
  if (!m.sideA || !m.sideB) return fail(err('ko.not_ready', `${matchId} doesn't have both sides yet.`));
  if (winner !== m.sideA && winner !== m.sideB) return fail(err('ko.not_in_match', `${winner} is not playing in ${matchId}.`));
  if (m.winner && m.winner !== winner) {
    const dependents = b.matches.filter((x) => (x.a.kind !== 'entrant' && x.a.of === matchId) || (x.b.kind !== 'entrant' && x.b.of === matchId));
    const played = dependents.filter((d) => d.winner && !d.bye);
    if (played.length) {
      return fail(
        err('ko.downstream_played', `Changing ${matchId}'s winner would invalidate ${played.map((d) => d.id).join(', ')}, which already has a result.`, 'Void the later result first, then correct this one.'),
      );
    }
  }
  return ok(propagate({ ...b, matches: b.matches.map((x) => (x.id === matchId ? { ...x, winner } : x)) }));
}

export function champion(b: Bracket): CompetitorId | null {
  return b.matches.find((m) => m.id === 'F')?.winner ?? null;
}

// ---------- Forming pairs from an individual leaderboard ----------

/** 'adjacent' is kept as an alias of 'top_with_top' for configs saved before it was renamed. */
export type PairFormation = 'balanced' | 'top_with_top' | 'adjacent' | 'manual';

/**
 * balanced: 1+N, 2+(N-1), ... (strongest with weakest) — pairs seeded by the better partner.
 * top_with_top (alias adjacent): 1+2, 3+4, ... (top players together).
 * manual: organizer supplies pairs; we validate them.
 */
export function formKnockoutPairs(
  qualifiedBySeed: CompetitorId[],
  method: PairFormation,
  manual?: [CompetitorId, CompetitorId][],
): Result<[CompetitorId, CompetitorId][]> {
  const n = qualifiedBySeed.length;
  if (n < 4) return fail(err('ko.pairs_count', `Pair formation needs at least 4 qualified players (have ${n}).`));
  if (n % 2 !== 0) {
    return fail(
      err(
        'ko.pairs_odd',
        `${n} players qualified, but doubles pairs need an even number.`,
        `Qualify ${n - 1} or ${n + 1} players, or replace a withdrawn qualifier with the next eligible player.`,
      ),
    );
  }
  if (method === 'manual') {
    if (!manual) return fail(err('ko.manual_missing', 'Manual pair formation needs the pairs.'));
    const flat = manual.flat();
    const q = new Set(qualifiedBySeed);
    const issues: Issue[] = [];
    if (new Set(flat).size !== flat.length) issues.push(err('ko.manual_dup', 'A player is in two pairs.'));
    const notQ = flat.filter((p) => !q.has(p));
    if (notQ.length) issues.push(err('ko.manual_not_qualified', `Not qualified: ${notQ.join(', ')}.`));
    const missing = qualifiedBySeed.filter((p) => !flat.includes(p));
    if (missing.length) issues.push(err('ko.manual_missing_players', `Qualified players without a pair: ${missing.join(', ')}.`));
    if (issues.length) return fail(...issues);
    const seedIdx = new Map(qualifiedBySeed.map((p, i) => [p, i]));
    const sorted = manual.slice().sort((x, y) => pairSeed(x, seedIdx) - pairSeed(y, seedIdx));
    return ok(sorted, [warn('ko.manual_seeded', 'Manual pairs are seeded by combined leaderboard position.')]);
  }
  const pairs: [CompetitorId, CompetitorId][] = [];
  if (method === 'adjacent' || method === 'top_with_top') for (let i = 0; i < n; i += 2) pairs.push([qualifiedBySeed[i], qualifiedBySeed[i + 1]]);
  else for (let i = 0; i < n / 2; i++) pairs.push([qualifiedBySeed[i], qualifiedBySeed[n - 1 - i]]);
  return ok(pairs);
}

const pairSeed = (p: [string, string], idx: Map<string, number>) => idx.get(p[0])! + idx.get(p[1])! + Math.min(idx.get(p[0])!, idx.get(p[1])!) / 100;
