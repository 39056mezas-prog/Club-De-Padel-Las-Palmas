import type { CompetitorId, Issue, PlannedMatch, Result, RoundPlan } from '../types.ts';
import { err, fail, ok, warn } from '../types.ts';
import { historyFrom, pairKey } from '../history.ts';
import { seededRng, shuffle } from '../rng.ts';
import { chooseResting } from './americano.ts';

/**
 * Within a group of 4 ranked players (1..4), who partners whom.
 *  '1+4_vs_2+3' is the standard Mexicano split (balanced).
 *  '1+3_vs_2+4' and '1+2_vs_3+4' are alternatives.
 */
export type MexicanoPattern = '1+4_vs_2+3' | '1+3_vs_2+4' | '1+2_vs_3+4';

export interface MexicanoConfig {
  courts: number;
  rounds: number;
  pattern: MexicanoPattern;
  /** Try another pattern within the group if the preferred one repeats a partnership. */
  avoidRepeatPartners: boolean;
  firstRound: 'random' | 'skill' | 'registration';
  skill?: Record<CompetitorId, number>;
  seed: number | string;
}

const PATTERNS: Record<MexicanoPattern, [number, number, number, number]> = {
  '1+4_vs_2+3': [0, 3, 1, 2],
  '1+3_vs_2+4': [0, 2, 1, 3],
  '1+2_vs_3+4': [0, 1, 2, 3],
};

export function validateMexicano(cfg: MexicanoConfig, playerCount: number): Issue[] {
  const issues: Issue[] = [];
  if (playerCount < 4) issues.push(err('mexicano.too_few_players', `At least 4 players are needed (have ${playerCount}).`));
  if (cfg.courts < 1) issues.push(err('mexicano.no_courts', 'At least 1 court is needed.'));
  if (cfg.firstRound === 'skill' && !cfg.skill) {
    issues.push(err('mexicano.skill_missing', 'First round by skill needs skill levels for players.', 'Add skill levels or choose random.'));
  }
  const resting = playerCount - Math.min(cfg.courts, Math.floor(playerCount / 4)) * 4;
  if (resting > 0) issues.push(warn('mexicano.resting_players', `${resting} player(s) will rest each round.`));
  return issues;
}

/**
 * Generates round `round`. Mexicano is generated one round at a time because
 * each round depends on the standings after the previous one.
 * @param ranking players ordered by current standings (best first). Ignored for round 1.
 */
export function generateMexicanoRound(
  cfg: MexicanoConfig,
  players: CompetitorId[],
  ranking: CompetitorId[],
  previousRounds: RoundPlan[],
  round: number,
  unavailable: CompetitorId[] = [],
): Result<RoundPlan> {
  const errors = validateMexicano(cfg, players.length).filter((i) => i.severity === 'error');
  if (errors.length) return fail(...errors);
  if (previousRounds.length !== round - 1) {
    return fail(err('mexicano.round_order', `Round ${round} can only be generated after round ${round - 1} is complete.`));
  }
  const rng = seededRng(`${cfg.seed}:mex:r${round}`);
  const h = historyFrom(previousRounds);
  const off = new Set(unavailable);
  const avail = players.filter((p) => !off.has(p));
  if (avail.length < 4) return fail(err('mexicano.round_too_few', `Round ${round}: only ${avail.length} players available.`));

  let order: CompetitorId[];
  if (round === 1) {
    if (cfg.firstRound === 'random') order = shuffle(avail, rng);
    else if (cfg.firstRound === 'skill') order = avail.slice().sort((a, b) => (cfg.skill![b] ?? 0) - (cfg.skill![a] ?? 0));
    else order = avail.slice();
  } else {
    const idx = new Map(ranking.map((p, i) => [p, i]));
    // players not in ranking (late joiners / substitutes) go to the bottom
    order = avail.slice().sort((a, b) => (idx.get(a) ?? 1e9) - (idx.get(b) ?? 1e9));
  }

  const matchesCount = Math.min(cfg.courts, Math.floor(avail.length / 4));
  const resting = new Set(chooseResting(order, avail.length - matchesCount * 4, h, round, rng));
  const playing = order.filter((p) => !resting.has(p));

  const warnings: Issue[] = [];
  const matches: PlannedMatch[] = [];
  for (let g = 0; g < matchesCount; g++) {
    const grp = playing.slice(g * 4, g * 4 + 4);
    const tryOrder: MexicanoPattern[] = [cfg.pattern, ...(Object.keys(PATTERNS) as MexicanoPattern[]).filter((p) => p !== cfg.pattern)];
    let chosen: PlannedMatch | null = null;
    for (const pat of cfg.avoidRepeatPartners ? tryOrder : [cfg.pattern]) {
      const [i1, i2, j1, j2] = PATTERNS[pat];
      const m: PlannedMatch = { court: g + 1, sideA: [grp[i1], grp[i2]], sideB: [grp[j1], grp[j2]] };
      const repeats = (h.partners.get(pairKey(grp[i1], grp[i2])) ?? 0) + (h.partners.get(pairKey(grp[j1], grp[j2])) ?? 0);
      if (!chosen) chosen = m;
      if (repeats === 0) {
        chosen = m;
        break;
      }
    }
    const rep = [chosen!.sideA, chosen!.sideB].filter((s) => (h.partners.get(pairKey(s[0], s[1])) ?? 0) > 0);
    if (rep.length) warnings.push(warn('mexicano.partner_repeat', `Court ${g + 1}: partnership repeat unavoidable within this ranking group.`));
    matches.push(chosen!);
  }
  return ok({ round, matches, resting: [...resting], unavailable: players.filter((p) => off.has(p)) }, warnings);
}
