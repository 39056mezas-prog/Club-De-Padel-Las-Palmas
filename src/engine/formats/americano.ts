import type { CompetitorId, Issue, PlannedMatch, Result, RoundPlan } from '../types.ts';
import { err, fail, ok, warn } from '../types.ts';
import { addRound, emptyHistory, historyFrom, pairKey, type History } from '../history.ts';
import { seededRng, shuffle, type Rng } from '../rng.ts';

export type RepeatPolicy = 'allow' | 'minimize' | 'forbid';

export interface AmericanoConfig {
  courts: number;
  rounds: number;
  partnerRepeats: RepeatPolicy;
  opponentRepeats: RepeatPolicy;
  /** If set, the generator tries to keep the two sides' summed skill close. */
  balanceBySkill: boolean;
  skill?: Record<CompetitorId, number>;
  seed: number | string;
  /** Search effort per round. Higher = better schedules, slower. */
  iterations?: number;
  /** Number of complete candidate schedules to try (best one is kept). */
  attempts?: number;
}

export interface AmericanoInput {
  players: CompetitorId[]; // available players
  /** Rounds already committed (played or locked). They are never changed. */
  lockedRounds: RoundPlan[];
  /** Players unavailable for specific rounds: round -> ids. */
  unavailable?: Record<number, CompetitorId[]>;
}

export interface ScheduleStats {
  maxPartnerRepeat: number; // max times any pair partnered
  maxOpponentRepeat: number;
  gamesMin: number;
  gamesMax: number;
}

export function validateAmericano(cfg: AmericanoConfig, playerCount: number): Issue[] {
  const issues: Issue[] = [];
  if (playerCount < 4) issues.push(err('americano.too_few_players', `At least 4 players are needed (have ${playerCount}).`));
  if (cfg.courts < 1) issues.push(err('americano.no_courts', 'At least 1 court is needed.'));
  if (cfg.rounds < 1) issues.push(err('americano.no_rounds', 'At least 1 round is needed.'));
  if (issues.length) return issues;

  const matchesPerRound = Math.min(cfg.courts, Math.floor(playerCount / 4));
  const playing = matchesPerRound * 4;
  const resting = playerCount - playing;
  if (cfg.courts * 4 > playerCount && playerCount % 4 === 0) {
    issues.push(
      warn('americano.idle_courts', `Only ${matchesPerRound} of ${cfg.courts} courts will be used each round with ${playerCount} players.`),
    );
  }
  if (resting > 0) {
    issues.push(
      warn(
        'americano.resting_players',
        `${resting} player${resting > 1 ? 's' : ''} will rest each round (${playerCount} players, ${matchesPerRound} matches per round).`,
        (cfg.rounds * resting) % playerCount === 0
          ? undefined
          : `With ${cfg.rounds} rounds, rests cannot be perfectly even. ${evenRoundsHint(playerCount, resting, cfg.rounds)}`,
      ),
    );
  }
  // Each player can partner each other player once: a player plays at most (n-1) games without a partner repeat.
  const maxGamesPerPlayer = Math.ceil((cfg.rounds * playing) / playerCount);
  if (cfg.partnerRepeats === 'forbid' && maxGamesPerPlayer > playerCount - 1) {
    issues.push(
      err(
        'americano.partner_repeat_impossible',
        `Each player would play about ${maxGamesPerPlayer} games but only has ${playerCount - 1} possible partners, so repeating partners is unavoidable.`,
        `Reduce rounds to ${Math.floor(((playerCount - 1) * playerCount) / playing)} or less, or set partner repeats to "minimize".`,
      ),
    );
  }
  return issues;
}

function evenRoundsHint(n: number, resting: number, rounds: number): string {
  // smallest multiple of n/gcd(n,resting) near rounds
  const g = gcd(n, resting);
  const step = n / g;
  const lower = Math.floor(rounds / step) * step;
  const upper = lower + step;
  const opts = [lower, upper].filter((x) => x > 0);
  return `Perfectly even rests happen at ${opts.join(' or ')} rounds.`;
}
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Picks who rests: players with the most games rest first; nobody rests twice in a row if avoidable. */
export function chooseResting(players: CompetitorId[], restCount: number, h: History, round: number, rng: Rng): CompetitorId[] {
  if (restCount <= 0) return [];
  const tie = new Map(shuffle(players, rng).map((p, i) => [p, i]));
  const sorted = players.slice().sort((x, y) => {
    const gx = h.games.get(x) ?? 0;
    const gy = h.games.get(y) ?? 0;
    if (gx !== gy) return gy - gx; // more games -> rest first
    const rx = h.rests.get(x) ?? 0;
    const ry = h.rests.get(y) ?? 0;
    if (rx !== ry) return rx - ry; // fewer rests -> rest first
    const lx = h.lastRested.get(x) === round - 1 ? 1 : 0;
    const ly = h.lastRested.get(y) === round - 1 ? 1 : 0;
    if (lx !== ly) return lx - ly; // rested last round -> play now
    return tie.get(x)! - tie.get(y)!;
  });
  return sorted.slice(0, restCount);
}

interface CostWeights {
  partner: number;
  opponent: number;
  skill: number;
}

function weights(cfg: AmericanoConfig): CostWeights {
  const w = (p: RepeatPolicy, base: number) => (p === 'allow' ? 0 : p === 'forbid' ? base * 100 : base);
  return { partner: w(cfg.partnerRepeats, 10), opponent: w(cfg.opponentRepeats, 3), skill: cfg.balanceBySkill ? 1 : 0 };
}

/** Cost of one 4-player group arranged as [a1,a2] vs [b1,b2]. Squared counts punish stacking repeats. */
function groupCost(g: CompetitorId[], h: History, w: CostWeights, skill?: Record<string, number>): number {
  const [a1, a2, b1, b2] = g;
  const pc = (x: string, y: string) => h.partners.get(pairKey(x, y)) ?? 0;
  const oc = (x: string, y: string) => h.opponents.get(pairKey(x, y)) ?? 0;
  let c = 0;
  const p1 = pc(a1, a2);
  const p2 = pc(b1, b2);
  c += w.partner * (p1 * p1 + p2 * p2 + p1 + p2);
  for (const x of [a1, a2]) for (const y of [b1, b2]) {
    const o = oc(x, y);
    c += w.opponent * (o * o + o);
  }
  if (w.skill && skill) {
    const s = (p: string) => skill[p] ?? 0;
    c += w.skill * Math.abs(s(a1) + s(a2) - s(b1) - s(b2));
  }
  return c;
}

/** Local search over an arrangement of 4k players into k matches. */
function arrange(players: CompetitorId[], h: History, w: CostWeights, cfg: AmericanoConfig, rng: Rng): { order: CompetitorId[]; cost: number } {
  const k = players.length / 4;
  const restarts = Math.max(4, Math.round((cfg.iterations ?? 400) / 50));
  let best: CompetitorId[] = players;
  let bestCost = Infinity;
  const groupOf = (i: number) => Math.floor(i / 4);
  for (let r = 0; r < restarts; r++) {
    const ord = shuffle(players, rng);
    const costs = Array.from({ length: k }, (_, gi) => groupCost(ord.slice(gi * 4, gi * 4 + 4), h, w, cfg.skill));
    let total = costs.reduce((s, x) => s + x, 0);
    let improved = true;
    let guard = 0;
    while (improved && guard++ < 200) {
      improved = false;
      for (let i = 0; i < ord.length; i++) {
        for (let j = i + 1; j < ord.length; j++) {
          const gi = groupOf(i);
          const gj = groupOf(j);
          // swapping within a group only matters if it changes the partnership split
          if (gi === gj && Math.floor((i % 4) / 2) === Math.floor((j % 4) / 2)) continue;
          [ord[i], ord[j]] = [ord[j], ord[i]];
          const ci = groupCost(ord.slice(gi * 4, gi * 4 + 4), h, w, cfg.skill);
          const cj = gi === gj ? 0 : groupCost(ord.slice(gj * 4, gj * 4 + 4), h, w, cfg.skill);
          const delta = gi === gj ? ci - costs[gi] : ci + cj - costs[gi] - costs[gj];
          if (delta < -1e-9) {
            costs[gi] = ci;
            if (gi !== gj) costs[gj] = cj;
            total += delta;
            improved = true;
          } else {
            [ord[i], ord[j]] = [ord[j], ord[i]];
          }
        }
      }
    }
    if (total < bestCost) {
      bestCost = total;
      best = ord.slice();
      if (total === 0) break;
    }
  }
  return { order: best, cost: bestCost };
}

/** Generates the next round given locked history. */
export function generateAmericanoRound(cfg: AmericanoConfig, input: AmericanoInput, round: number, h?: History): Result<RoundPlan> {
  const hist = h ?? historyFrom(input.lockedRounds);
  const rng = seededRng(`${cfg.seed}:r${round}`);
  const unavailable = new Set(input.unavailable?.[round] ?? []);
  const avail = input.players.filter((p) => !unavailable.has(p));
  if (avail.length < 4) {
    return fail(err('americano.round_too_few', `Round ${round}: only ${avail.length} players are available; 4 are needed for a match.`));
  }
  const matchesCount = Math.min(cfg.courts, Math.floor(avail.length / 4));
  const resting = chooseResting(avail, avail.length - matchesCount * 4, hist, round, rng);
  const restSet = new Set(resting);
  const playing = avail.filter((p) => !restSet.has(p));
  const w = weights(cfg);
  const { order } = arrange(playing, hist, w, cfg, rng);
  const matches: PlannedMatch[] = [];
  for (let i = 0; i < matchesCount; i++) {
    const g = order.slice(i * 4, i * 4 + 4);
    matches.push({ court: i + 1, sideA: [g[0], g[1]], sideB: [g[2], g[3]] });
  }
  const plan: RoundPlan = { round, matches, resting, unavailable: input.players.filter((p) => unavailable.has(p)) };

  // Enforce 'forbid' as a hard constraint after search.
  const warnings: Issue[] = [];
  for (const m of matches) {
    for (const side of [m.sideA, m.sideB]) {
      const n = hist.partners.get(pairKey(side[0], side[1])) ?? 0;
      if (n > 0) {
        const msg = `Round ${round}: ${side[0]} and ${side[1]} partner again (already partnered ${n}×).`;
        if (cfg.partnerRepeats === 'forbid') {
          return fail(err('americano.partner_repeat', msg, 'No repeat-free arrangement was found. Allow minimized repeats or reduce rounds.'));
        }
        if (cfg.partnerRepeats === 'minimize') warnings.push(warn('americano.partner_repeat', msg));
      }
    }
  }
  return ok(plan, warnings);
}

/** Generates all remaining rounds (preview). Locked rounds are kept exactly as they are. */
export function generateAmericanoSchedule(cfg: AmericanoConfig, input: AmericanoInput): Result<{ rounds: RoundPlan[]; stats: ScheduleStats }> {
  const issues = validateAmericano(cfg, input.players.length);
  const errors = issues.filter((i) => i.severity === 'error');
  if (errors.length) return fail(...errors);
  const baseWarnings = issues.filter((i) => i.severity === 'warning');

  // Round-by-round greedy search can paint itself into a corner late in the schedule,
  // so we build several complete candidate schedules (deterministic sub-seeds) and keep the best.
  const attempts = Math.max(1, cfg.attempts ?? 12);
  let best: { rounds: RoundPlan[]; stats: ScheduleStats; warnings: Issue[]; score: number } | null = null;
  let lastFailure: Result<never> | null = null;
  for (let a = 0; a < attempts; a++) {
    const attemptCfg = { ...cfg, seed: a === 0 ? cfg.seed : `${cfg.seed}#${a}` };
    const h = emptyHistory();
    for (const r of input.lockedRounds) addRound(h, r);
    const rounds = input.lockedRounds.slice();
    const warnings: Issue[] = [];
    let failed = false;
    for (let r = input.lockedRounds.length + 1; r <= cfg.rounds; r++) {
      const res = generateAmericanoRound(attemptCfg, input, r, h);
      if (!res.ok) {
        lastFailure = res as Result<never>;
        failed = true;
        break;
      }
      warnings.push(...res.warnings);
      addRound(h, res.value);
      rounds.push(res.value);
    }
    if (failed) continue;
    const stats = scheduleStats(rounds, input.players);
    const score = stats.maxPartnerRepeat * 1e6 + stats.maxOpponentRepeat * 1e3 + warnings.length;
    if (!best || score < best.score) best = { rounds, stats, warnings, score };
    if (stats.maxPartnerRepeat <= 1 && stats.maxOpponentRepeat <= Math.ceil(minOpponentRepeat(cfg, input.players.length))) break;
  }
  if (!best) return lastFailure ?? fail(err('americano.no_schedule', 'No valid schedule could be generated.'));
  return ok({ rounds: best.rounds, stats: best.stats }, [...baseWarnings, ...best.warnings]);
}

/** Lower bound on how often some pair must meet as opponents. */
function minOpponentRepeat(cfg: AmericanoConfig, n: number): number {
  const matches = Math.min(cfg.courts, Math.floor(n / 4));
  const oppPairings = cfg.rounds * matches * 4; // each match creates 4 opponent pairs
  return Math.max(1, oppPairings / ((n * (n - 1)) / 2));
}

export function scheduleStats(rounds: RoundPlan[], players: CompetitorId[]): ScheduleStats {
  const h = historyFrom(rounds);
  const games = players.map((p) => h.games.get(p) ?? 0);
  return {
    maxPartnerRepeat: Math.max(0, ...h.partners.values()),
    maxOpponentRepeat: Math.max(0, ...h.opponents.values()),
    gamesMin: Math.min(...games),
    gamesMax: Math.max(...games),
  };
}
