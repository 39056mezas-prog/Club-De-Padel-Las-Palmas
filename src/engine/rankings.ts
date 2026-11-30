import type { CompetitorId, ConfirmedMatch, Issue, MatchEntry } from './types.ts';
import { err, fail, ok, warn, type Result } from './types.ts';
import { seededRng, shuffle } from './rng.ts';
import { matchEntries } from './scoring.ts';

/**
 * "Scored" values come from matches (points/games won on court).
 * "Ranking points" come from results (W/D/L table). The config picks which one decides position.
 */
export type Metric =
  | 'points' // total points/games scored on court
  | 'avg_points' // points per match played (fair when participation is uneven)
  | 'ranking_points' // W/D/L table points
  | 'wins'
  | 'win_pct'
  | 'point_diff'
  | 'points_for'
  | 'sets_diff'
  | 'head_to_head'
  | 'fewer_matches';

export interface RankingConfig {
  primary: Exclude<Metric, 'head_to_head'>;
  tiebreakers: Metric[];
  rankingPoints: { win: number; draw: number; loss: number; walkoverLoss: number };
  /**
   * How to treat rounds a player rested (Americano/Mexicano with byes). Rounds a player was
   * *unavailable* never count as rests.
   *  - none: no points for resting (default)
   *  - average_points: credit the player's own average points per match for each rest
   *  - fixed_points: credit `restFixedPoints` for each rest
   */
  restCompensation: 'none' | 'average_points' | 'fixed_points';
  restFixedPoints?: number;
}

/** Metrics that accumulate per match played, and therefore favour players who played more matches. */
export const CUMULATIVE_METRICS: ReadonlySet<Metric> = new Set<Metric>(['points', 'ranking_points', 'wins', 'points_for', 'point_diff', 'sets_diff']);

/** Config-level checks the wizard shows before the tournament starts. */
export function validateRankingConfig(cfg: RankingConfig): Issue[] {
  const out: Issue[] = [];
  if (cfg.restCompensation === 'fixed_points' && !(typeof cfg.restFixedPoints === 'number' && cfg.restFixedPoints >= 0)) {
    out.push({ code: 'rankings.rest_points_missing', message: 'Fixed rest compensation needs a number of points per rest (0 or more).', severity: 'error' });
  }
  if ((cfg.primary as string) === 'head_to_head') {
    out.push({ code: 'rankings.h2h_primary', message: 'Head-to-head can only be a tiebreaker, not the main ranking method.', severity: 'error' });
  }
  if (new Set(cfg.tiebreakers).size !== cfg.tiebreakers.length) {
    out.push({ code: 'rankings.duplicate_tiebreaker', message: 'A tiebreaker is listed twice.', severity: 'error' });
  }
  return out;
}

export const DEFAULT_AMERICANO_RANKING: RankingConfig = {
  primary: 'points',
  tiebreakers: ['wins', 'point_diff', 'head_to_head'],
  rankingPoints: { win: 3, draw: 1, loss: 0, walkoverLoss: 0 },
  restCompensation: 'none',
};

export const DEFAULT_TEAM_RANKING: RankingConfig = {
  primary: 'ranking_points',
  tiebreakers: ['head_to_head', 'sets_diff', 'point_diff', 'points_for'],
  rankingPoints: { win: 3, draw: 1, loss: 0, walkoverLoss: 0 },
  restCompensation: 'none',
};

export interface Standing {
  position: number; // shared positions for unresolved ties (1,2,2,4)
  competitor: CompetitorId;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
  setsWon: number;
  setsLost: number;
  rankingPoints: number;
  restCredit: number; // points credited for rests (if compensation enabled)
  rests: number; // rounds rested (not counting unavailability)
  totalPoints: number; // pointsFor + restCredit
  winPct: number;
  /** True if still tied with a neighbour after all tiebreakers. */
  tied: boolean;
  /** Human-readable explanation of what separated this competitor from the one above. */
  decidedBy?: Metric | 'unresolved';
}

export interface StandingsInput {
  competitors: CompetitorId[];
  matches: ConfirmedMatch[];
  /** Map an on-court competitor in a given round to who gets credit (substitution policy). */
  credit?: (competitor: CompetitorId, round: number) => CompetitorId;
  /** Rounds each competitor rested, for rest compensation. */
  rests?: Map<CompetitorId, number>;
}

export function computeStandings(cfg: RankingConfig, input: StandingsInput): { standings: Standing[]; entries: MatchEntry[]; warnings: Issue[] } {
  const entries = input.matches.flatMap((m) => matchEntries(m, input.credit));
  const rows = new Map<CompetitorId, Standing>();
  for (const c of input.competitors) rows.set(c, blank(c));
  for (const e of entries) {
    const r = rows.get(e.creditedTo) ?? rows.set(e.creditedTo, blank(e.creditedTo)).get(e.creditedTo)!;
    r.played++;
    r.pointsFor += e.scored;
    r.pointsAgainst += e.conceded;
    r.setsWon += e.setsWon;
    r.setsLost += e.setsLost;
    if (e.result === 'W') r.wins++;
    else if (e.result === 'D') r.draws++;
    else r.losses++;
    r.rankingPoints +=
      e.result === 'W'
        ? cfg.rankingPoints.win
        : e.result === 'D'
          ? cfg.rankingPoints.draw
          : e.outcome === 'walkover'
            ? cfg.rankingPoints.walkoverLoss
            : cfg.rankingPoints.loss;
  }
  for (const r of rows.values()) {
    r.pointDiff = r.pointsFor - r.pointsAgainst;
    r.winPct = r.played ? r.wins / r.played : 0;
    const rests = input.rests?.get(r.competitor) ?? 0;
    if (cfg.restCompensation === 'average_points') {
      r.restCredit = r.played ? Math.round((r.pointsFor / r.played) * rests * 100) / 100 : 0;
    } else if (cfg.restCompensation === 'fixed_points') {
      r.restCredit = rests * (cfg.restFixedPoints ?? 0);
    }
    r.rests = rests;
    r.totalPoints = r.pointsFor + r.restCredit;
  }

  const metrics: Metric[] = [cfg.primary, ...cfg.tiebreakers.filter((t) => t !== cfg.primary)];
  const ordered = resolve(Array.from(rows.values()), metrics, 0, entries);
  // assign positions
  const out: Standing[] = [];
  const warnings: Issue[] = [];
  let pos = 1;
  for (let gi = 0; gi < ordered.length; gi++) {
    const group = ordered[gi];
    for (const s of group.items) {
      s.position = pos;
      s.tied = group.items.length > 1;
      s.decidedBy = group.items.length > 1 ? 'unresolved' : group.decidedBy;
      out.push(s);
    }
    if (group.items.length > 1) {
      warnings.push(
        warn(
          'rankings.unresolved_tie',
          `${group.items.map((s) => s.competitor).join(', ')} are tied at position ${pos} after all tiebreakers.`,
          'Add a tiebreaker, play a decider, or resolve manually.',
        ),
      );
    }
    pos += group.items.length;
  }
  warnings.push(...participationWarnings(cfg, out));
  return { standings: out, entries, warnings };
}

/**
 * Warns when matches played differ and the ranking method rewards volume.
 * Always computed from the actual standings, so the organizer sees it as soon as it happens.
 */
export function participationWarnings(cfg: RankingConfig, standings: Standing[]): Issue[] {
  if (standings.length < 2) return [];
  const played = standings.map((s) => s.played);
  const min = Math.min(...played);
  const max = Math.max(...played);
  if (min === max || !CUMULATIVE_METRICS.has(cfg.primary)) return [];
  const fewer = standings.filter((s) => s.played === min).map((s) => s.competitor);
  const compensated = cfg.restCompensation !== 'none';
  return [
    warn(
      'rankings.unequal_participation',
      `Matches played range from ${min} to ${max}. Ranking by ${cfg.primary.replace('_', ' ')} favours players with more matches` +
        (compensated ? ' (rest compensation offsets rests, but not missed rounds).' : '.') +
        ` Fewest matches: ${fewer.join(', ')}.`,
      'Rank by average points per match or win percentage, or enable rest compensation.',
    ),
  ];
}

function blank(c: CompetitorId): Standing {
  return {
    position: 0, competitor: c, played: 0, wins: 0, draws: 0, losses: 0, pointsFor: 0, pointsAgainst: 0,
    pointDiff: 0, setsWon: 0, setsLost: 0, rankingPoints: 0, restCredit: 0, rests: 0, totalPoints: 0, winPct: 0, tied: false,
  };
}

interface Group {
  items: Standing[];
  decidedBy?: Metric;
}

/**
 * Recursive tie resolution. Each metric splits tied groups into ordered sub-groups.
 * Head-to-head is computed only among the members of the currently tied group (mini-league),
 * which is what makes it non-transitive-safe.
 */
function resolve(items: Standing[], metrics: Metric[], mi: number, entries: MatchEntry[], decidedBy?: Metric): Group[] {
  if (items.length <= 1) return [{ items, decidedBy }];
  if (mi >= metrics.length) {
    // Stable, deterministic order for display; still flagged as tied.
    return [{ items: items.slice().sort((a, b) => a.competitor.localeCompare(b.competitor)), decidedBy }];
  }
  const metric = metrics[mi];
  const value = valueFn(metric, items, entries);
  const sorted = items.slice().sort((a, b) => value(b) - value(a));
  const groups: Standing[][] = [];
  for (const s of sorted) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(value(last[0]) - value(s)) < 1e-9) last.push(s);
    else groups.push([s]);
  }
  if (groups.length === 1) return resolve(items, metrics, mi + 1, entries, decidedBy);
  return groups.flatMap((g, i) => resolve(g, metrics, mi + 1, entries, i === 0 ? decidedBy : metric));
}

function valueFn(metric: Metric, group: Standing[], entries: MatchEntry[]): (s: Standing) => number {
  switch (metric) {
    case 'points': return (s) => s.totalPoints;
    case 'avg_points': return (s) => (s.played ? s.pointsFor / s.played : 0);
    case 'ranking_points': return (s) => s.rankingPoints;
    case 'wins': return (s) => s.wins;
    case 'win_pct': return (s) => s.winPct;
    case 'point_diff': return (s) => s.pointDiff;
    case 'points_for': return (s) => s.pointsFor;
    case 'sets_diff': return (s) => s.setsWon - s.setsLost;
    case 'fewer_matches': return (s) => -s.played;
    case 'head_to_head': {
      const ids = new Set(group.map((s) => s.competitor));
      // Count wins only in matches where all opponents are in the tied group
      // and the competitor's own side contains no other group member (true head-to-head).
      const h2h = new Map<string, number>();
      for (const e of entries) {
        if (!ids.has(e.creditedTo)) continue;
        if (!e.opponents.some((o) => ids.has(o))) continue;
        if (e.partners.some((p) => ids.has(p))) continue;
        const v = e.result === 'W' ? 1 : e.result === 'D' ? 0.5 : 0;
        h2h.set(e.creditedTo, (h2h.get(e.creditedTo) ?? 0) + v);
      }
      return (s) => h2h.get(s.competitor) ?? 0;
    }
  }
}

export interface QualificationResult {
  qualified: CompetitorId[];
  /** Non-empty when the cutoff falls inside an unresolved tie: the organizer must decide. */
  cutoffTie: CompetitorId[];
  issues: Issue[];
}

export function qualify(standings: Standing[], count: number, excluded: Set<CompetitorId> = new Set()): QualificationResult {
  const eligible = standings.filter((s) => !excluded.has(s.competitor));
  if (eligible.length < count) {
    return {
      qualified: eligible.map((s) => s.competitor),
      cutoffTie: [],
      issues: [warn('qualify.not_enough', `Only ${eligible.length} eligible competitors for ${count} spots.`)],
    };
  }
  const boundary = eligible[count - 1];
  const next = eligible[count];
  if (next && boundary.tied && next.tied && boundary.position === next.position) {
    const tiedGroup = eligible.filter((s) => s.position === boundary.position);
    const safe = eligible.filter((s) => s.position < boundary.position).map((s) => s.competitor);
    return {
      qualified: safe,
      cutoffTie: tiedGroup.map((s) => s.competitor),
      issues: [
        warn(
          'qualify.cutoff_tie',
          `${count - safe.length} spot(s) remain but ${tiedGroup.length} competitors are tied at position ${boundary.position}.`,
          'Resolve with a decider match, manual choice, or random draw before generating the knockout stage.',
        ),
      ],
    };
  }
  return { qualified: eligible.slice(0, count).map((s) => s.competitor), cutoffTie: [], issues: [] };
}

export type CutoffTieResolution =
  | { method: 'random_draw'; seed: string } // deterministic, seed stored in the audit log
  | { method: 'manual'; chosen: CompetitorId[] } // organizer picks
  | { method: 'decider' }; // play-off match(es) among the tied competitors

export type CutoffTieOutcome =
  | { kind: 'resolved'; qualified: CompetitorId[] }
  | { kind: 'needs_decider'; tied: CompetitorId[]; spots: number; alreadyQualified: CompetitorId[] };

/**
 * Resolves a tie that straddles the qualification cutoff. Always explicit: the engine never silently
 * picks. `count` is the total number of qualification spots.
 */
export function resolveCutoffTie(q: QualificationResult, count: number, how: CutoffTieResolution): Result<CutoffTieOutcome> {
  if (q.cutoffTie.length === 0) return ok({ kind: 'resolved', qualified: q.qualified });
  const spots = count - q.qualified.length;
  if (how.method === 'decider') {
    return ok({ kind: 'needs_decider', tied: q.cutoffTie, spots, alreadyQualified: q.qualified });
  }
  if (how.method === 'random_draw') {
    if (!how.seed) return fail(err('qualify.seed_missing', 'A random draw needs a recorded seed.'));
    const picked = shuffle(q.cutoffTie.slice().sort(), seededRng(how.seed)).slice(0, spots);
    return ok({ kind: 'resolved', qualified: [...q.qualified, ...picked] });
  }
  const chosen = how.chosen;
  const tied = new Set(q.cutoffTie);
  if (new Set(chosen).size !== chosen.length) return fail(err('qualify.manual_duplicate', 'A competitor was chosen twice.'));
  const outsiders = chosen.filter((c) => !tied.has(c));
  if (outsiders.length) return fail(err('qualify.manual_not_tied', `Only tied competitors can be chosen; not tied: ${outsiders.join(', ')}.`));
  if (chosen.length !== spots) {
    return fail(err('qualify.manual_count', `Choose exactly ${spots} of the ${q.cutoffTie.length} tied competitors (chose ${chosen.length}).`));
  }
  // keep tie-group order stable for seeding
  return ok({ kind: 'resolved', qualified: [...q.qualified, ...q.cutoffTie.filter((c) => chosen.includes(c))] });
}
