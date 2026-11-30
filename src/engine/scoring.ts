import type { ConfirmedMatch, MatchEntry, MatchScore, Result, ScoringConfig, SetScore } from './types.ts';
import { err, fail, ok } from './types.ts';

const isNonNegInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

export interface ScoreRules {
  /** Knockout matches (and any match that must produce a winner) reject draws. */
  requireWinner?: boolean;
}

/** Validates a raw score against the tournament's scoring config and returns a normalized score. */
export function validateScore(cfg: ScoringConfig, score: MatchScore, rules: ScoreRules = {}): Result<MatchScore> {
  if (score === null || typeof score !== 'object') {
    return fail(err('score.missing', 'A score is required.'));
  }
  const r = validateScoreShape(cfg, score);
  if (r.ok && rules.requireWinner && r.value.a === r.value.b) {
    return fail(
      err('score.draw_in_knockout', `This match needs a winner, but ${r.value.a}-${r.value.b} is a draw.`, 'Play a deciding point or tie-break and enter the final score.'),
    );
  }
  return r;
}

function validateScoreShape(cfg: ScoringConfig, score: MatchScore): Result<MatchScore> {
  if (cfg.mode !== 'sets' && (!isNonNegInt(score.a) || !isNonNegInt(score.b))) {
    return fail(err('score.not_integer', 'Scores must be whole numbers of 0 or more.'));
  }
  switch (cfg.mode) {
    case 'points_total': {
      if (score.a + score.b !== cfg.total) {
        return fail(
          err(
            'score.total_mismatch',
            `Points must add up to ${cfg.total} (entered ${score.a} + ${score.b} = ${score.a + score.b}).`,
            `Check the score, e.g. ${Math.ceil(cfg.total / 2) + 1}-${cfg.total - Math.ceil(cfg.total / 2) - 1}.`,
          ),
        );
      }
      return ok({ a: score.a, b: score.b });
    }
    case 'points_race': {
      const hi = Math.max(score.a, score.b);
      const lo = Math.min(score.a, score.b);
      if (hi !== cfg.target || lo >= cfg.target) {
        return fail(err('score.race_invalid', `Exactly one side must reach ${cfg.target} points.`));
      }
      return ok({ a: score.a, b: score.b });
    }
    case 'games': {
      if (cfg.target === undefined) {
        if (score.a === score.b && !cfg.allowDraw) {
          return fail(err('score.draw_not_allowed', 'Draws are not allowed in this tournament.'));
        }
        return ok({ a: score.a, b: score.b });
      }
      const t = cfg.target;
      const hi = Math.max(score.a, score.b);
      const lo = Math.min(score.a, score.b);
      const normalWin = hi === t && lo < t;
      const tiebreakWin = hi === t + 1 && lo === t;
      if (!normalWin && !tiebreakWin) {
        return fail(
          err('score.games_invalid', `Winner must reach ${t} games (or ${t + 1}-${t} after a tie-break).`),
        );
      }
      return ok({ a: score.a, b: score.b });
    }
    case 'sets':
      return validateSets(cfg, score.sets ?? []);
  }
}

function validateSets(cfg: Extract<ScoringConfig, { mode: 'sets' }>, sets: SetScore[]): Result<MatchScore> {
  const need = Math.ceil(cfg.bestOf / 2);
  let a = 0;
  let b = 0;
  for (let i = 0; i < sets.length; i++) {
    if (a === need || b === need) {
      return fail(err('score.extra_set', `Set ${i + 1} was entered after the match was already decided.`));
    }
    const s = sets[i];
    if (!isNonNegInt(s.a) || !isNonNegInt(s.b)) return fail(err('score.not_integer', 'Set scores must be whole numbers.'));
    const isDecider = a === need - 1 && b === need - 1 && cfg.bestOf > 1;
    const winner = isDecider && cfg.superTiebreakDecider ? superTiebreakWinner(s) : setWinner(cfg, s);
    if (!winner) {
      return fail(
        err(
          'score.set_invalid',
          isDecider && cfg.superTiebreakDecider
            ? `Set ${i + 1} is a super tie-break: first to 10, win by 2 (entered ${s.a}-${s.b}).`
            : `Set ${i + 1} score ${s.a}-${s.b} is not a valid set to ${cfg.gamesPerSet}.`,
        ),
      );
    }
    if (winner === 'A') a++;
    else b++;
  }
  if (a !== need && b !== need) {
    return fail(err('score.incomplete', `A side must win ${need} set${need > 1 ? 's' : ''}.`));
  }
  return ok({ a, b, sets: sets.map((s) => ({ a: s.a, b: s.b })) });
}

function setWinner(cfg: { gamesPerSet: number; tiebreakAt: number }, s: SetScore): 'A' | 'B' | null {
  const g = cfg.gamesPerSet;
  const hi = Math.max(s.a, s.b);
  const lo = Math.min(s.a, s.b);
  const w = s.a > s.b ? 'A' : 'B';
  if (hi === g && hi - lo >= 2) return w; // 6-0 .. 6-4
  if (hi === g + 1 && lo === g - 1) return w; // 7-5
  if (hi === cfg.tiebreakAt + 1 && lo === cfg.tiebreakAt) return w; // 7-6
  return null;
}

function superTiebreakWinner(s: SetScore): 'A' | 'B' | null {
  const hi = Math.max(s.a, s.b);
  const lo = Math.min(s.a, s.b);
  if ((hi === 10 && lo <= 8) || (hi > 10 && hi - lo === 2)) return s.a > s.b ? 'A' : 'B';
  return null;
}

export interface WalkoverPolicy {
  /** Score awarded for a walkover, e.g. full points to winner in points_total. */
  winnerScore: number;
  loserScore: number;
}

/**
 * Expands a confirmed match into one entry per competitor on court.
 * Games-within-sets are counted as scored/conceded for set formats.
 */
export function matchEntries(m: ConfirmedMatch, credit: (competitor: string, round: number) => string = (c) => c): MatchEntry[] {
  let aScore = m.score.a;
  let bScore = m.score.b;
  let setsA = 0;
  let setsB = 0;
  if (m.score.sets && m.score.sets.length) {
    aScore = m.score.sets.reduce((s, x) => s + x.a, 0);
    bScore = m.score.sets.reduce((s, x) => s + x.b, 0);
    setsA = m.score.a;
    setsB = m.score.b;
  }
  let resA: 'W' | 'D' | 'L';
  if (m.outcome === 'walkover') resA = m.walkoverWinner === 'A' ? 'W' : 'L';
  else resA = m.score.a > m.score.b ? 'W' : m.score.a < m.score.b ? 'L' : 'D';
  const resB = resA === 'W' ? 'L' : resA === 'L' ? 'W' : 'D';

  const mk = (c: string, own: string[], opp: string[], sc: number, co: number, sw: number, sl: number, r: 'W' | 'D' | 'L'): MatchEntry => ({
    matchId: m.id,
    round: m.round,
    competitor: c,
    creditedTo: credit(c, m.round),
    partners: own.filter((x) => x !== c),
    opponents: opp,
    scored: sc,
    conceded: co,
    setsWon: sw,
    setsLost: sl,
    result: r,
    outcome: m.outcome,
  });
  return [
    ...m.sideA.map((c) => mk(c, m.sideA, m.sideB, aScore, bScore, setsA, setsB, resA)),
    ...m.sideB.map((c) => mk(c, m.sideB, m.sideA, bScore, aScore, setsB, setsA, resB)),
  ];
}
