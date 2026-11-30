import type { CompetitorId, Issue, Result } from './types.ts';
import { err, fail, ok, warn } from './types.ts';
import type { Standing } from './rankings.ts';

/**
 * Credit policy decides who owns points earned in matches:
 *  - keep_with_original: past points stay with the original; the substitute earns their own from now on.
 *  - transfer_to_substitute: the substitute inherits the original's past results (takes over the "slot").
 *  - credit_original: (temporary subs) the substitute plays, but points go to the original player.
 */
export type CreditPolicy = 'keep_with_original' | 'transfer_to_substitute' | 'credit_original';
export type SubMethod = 'automatic_ranking' | 'automatic_waitlist' | 'manual' | 'temporary';

export interface Substitution {
  id: string;
  out: CompetitorId;
  in: CompetitorId;
  method: SubMethod;
  policy: CreditPolicy;
  fromRound: number; // first round the substitute plays
  toRound?: number; // inclusive; undefined = rest of tournament
  reason: string;
  at: string; // ISO timestamp
  by: string; // user id
}

export interface SchedMatch {
  id: string;
  round: number;
  status: 'scheduled' | 'ready' | 'in_progress' | 'completed' | 'disputed' | 'cancelled';
  sideA: CompetitorId[];
  sideB: CompetitorId[];
}

export interface SubstitutionPolicyConfig {
  allowedMethods: SubMethod[];
  allowedPolicies: CreditPolicy[];
}

/**
 * Applies a substitution to unplayed matches only. Completed / in-progress matches are never touched;
 * if one falls inside the substitution window the change is rejected with an explanation.
 */
export function applySubstitution(
  matches: SchedMatch[],
  sub: Substitution,
  rules: SubstitutionPolicyConfig,
): Result<{ matches: SchedMatch[]; affected: string[] }> {
  if (!rules.allowedMethods.includes(sub.method)) {
    return fail(err('sub.method_not_allowed', `Substitution method "${sub.method}" is not allowed in this tournament.`));
  }
  if (!rules.allowedPolicies.includes(sub.policy)) {
    return fail(err('sub.policy_not_allowed', `Points policy "${sub.policy}" is not allowed in this tournament.`));
  }
  if (sub.out === sub.in) return fail(err('sub.same_player', 'A player cannot replace themselves.'));
  if (sub.method === 'temporary' && sub.toRound === undefined) {
    return fail(err('sub.temporary_needs_end', 'A temporary substitution needs an end round.'));
  }
  if (sub.toRound !== undefined && sub.toRound < sub.fromRound) {
    return fail(err('sub.bad_window', 'End round is before start round.'));
  }
  const inWindow = (r: number) => r >= sub.fromRound && (sub.toRound === undefined || r <= sub.toRound);
  const has = (m: SchedMatch, p: string) => m.sideA.includes(p) || m.sideB.includes(p);

  const issues: Issue[] = [];
  const affected: string[] = [];
  const out = matches.map((m) => {
    if (!inWindow(m.round) || !has(m, sub.out) || m.status === 'cancelled') return m;
    if (m.status === 'completed' || m.status === 'in_progress' || m.status === 'disputed') {
      issues.push(
        err(
          'sub.touches_played_match',
          `Match ${m.id} (round ${m.round}) is ${m.status.replace('_', ' ')} and cannot be changed.`,
          `Start the substitution from round ${m.round + 1}, or correct that match's result first.`,
        ),
      );
      return m;
    }
    // substitute must be free in that round
    const clash = matches.find((o) => o.round === m.round && o.id !== m.id && o.status !== 'cancelled' && has(o, sub.in));
    if (clash || has(m, sub.in)) {
      issues.push(
        err('sub.double_booked', `${sub.in} is already playing in round ${m.round} (match ${(clash ?? m).id}).`, 'Pick another substitute or regenerate that round.'),
      );
      return m;
    }
    affected.push(m.id);
    const swap = (s: CompetitorId[]) => s.map((p) => (p === sub.out ? sub.in : p));
    return { ...m, sideA: swap(m.sideA), sideB: swap(m.sideB) };
  });
  if (issues.length) return fail(...issues);
  const warnings = affected.length === 0 ? [warn('sub.no_matches', `${sub.out} has no unplayed matches in that window; only future generation is affected.`)] : [];
  return ok({ matches: out, affected }, warnings);
}

/**
 * Builds the credit function used by rankings. For each (on-court player, round) it says who gets the points.
 * Chains are resolved (A -> B -> C).
 */
export function creditResolver(subs: Substitution[]): (competitor: CompetitorId, round: number) => CompetitorId {
  return (competitor, round) => {
    let c = competitor;
    const seen = new Set<string>();
    while (!seen.has(c)) {
      seen.add(c);
      const s = subs.find((x) => x.in === c && round >= x.fromRound && (x.toRound === undefined || round <= x.toRound));
      if (s?.policy === 'credit_original') {
        c = s.out;
        continue;
      }
      break;
    }
    // transfer: everything the original earned (any round) goes to the substitute
    const seen2 = new Set<string>();
    while (!seen2.has(c)) {
      seen2.add(c);
      const t = subs.find((x) => x.out === c && x.policy === 'transfer_to_substitute');
      if (!t) break;
      c = t.in;
    }
    return c;
  };
}

/** Automatic replacement: best-ranked eligible competitor not already in the field. */
export function nextEligibleFromRanking(standings: Standing[], excluded: Set<CompetitorId>): CompetitorId | null {
  return standings.find((s) => !excluded.has(s.competitor))?.competitor ?? null;
}

export function nextFromWaitlist(waitlist: { player: CompetitorId; position: number; available: boolean }[]): CompetitorId | null {
  return waitlist.filter((w) => w.available).sort((a, b) => a.position - b.position)[0]?.player ?? null;
}
