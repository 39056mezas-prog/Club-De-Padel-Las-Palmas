import type { CompetitorId, RoundPlan } from './types.ts';

/** Partner/opponent/participation history, derived from rounds already planned or played. */
export interface History {
  games: Map<CompetitorId, number>;
  rests: Map<CompetitorId, number>;
  lastRested: Map<CompetitorId, number>; // round number
  partners: Map<string, number>; // pairKey -> count
  opponents: Map<string, number>;
}

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function emptyHistory(): History {
  return { games: new Map(), rests: new Map(), lastRested: new Map(), partners: new Map(), opponents: new Map() };
}

const inc = (m: Map<string, number>, k: string, by = 1) => m.set(k, (m.get(k) ?? 0) + by);

export function addRound(h: History, r: RoundPlan): void {
  for (const m of r.matches) {
    for (const p of [...m.sideA, ...m.sideB]) inc(h.games, p);
    if (m.sideA.length === 2) inc(h.partners, pairKey(m.sideA[0], m.sideA[1]));
    if (m.sideB.length === 2) inc(h.partners, pairKey(m.sideB[0], m.sideB[1]));
    for (const a of m.sideA) for (const b of m.sideB) inc(h.opponents, pairKey(a, b));
  }
  for (const p of r.resting) {
    inc(h.rests, p);
    h.lastRested.set(p, r.round);
  }
}

export function historyFrom(rounds: RoundPlan[]): History {
  const h = emptyHistory();
  for (const r of rounds) addRound(h, r);
  return h;
}
